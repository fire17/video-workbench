import Foundation
import SwiftUI
import AVFoundation
import Speech
#if os(iOS)
import UIKit
#else
import AppKit
#endif

struct StudioVoice: Identifiable {
    let id: String
    let name: String
    static let catalog: [StudioVoice] = {
        guard let url = Bundle.main.url(forResource: "voices", withExtension: "tsv", subdirectory: "NativeAssets"),
              let raw = try? String(contentsOf: url, encoding: .utf8) else { return [.init(id: "noa", name: "נועה")] }
        return raw.split(separator: "\n").compactMap { row -> StudioVoice? in
            let pair = row.split(separator: "\t")
            return pair.count == 2 ? .init(id: String(pair[0]), name: String(pair[1])) : nil
        }
    }()
}

struct SpeechRequest: Encodable {
    let text: String
    let voice: String
    let level: Int
    let dynamic: Bool
}

final class LocalOnly: NSObject, URLSessionTaskDelegate {
    func urlSession(_ session: URLSession, task: URLSessionTask,
                    willPerformHTTPRedirection response: HTTPURLResponse,
                    newRequest request: URLRequest, completionHandler: @escaping (URLRequest?) -> Void) {
        completionHandler(nil)
    }
}

@MainActor
final class Studio: NSObject, ObservableObject, AVSpeechSynthesizerDelegate, AVAudioPlayerDelegate {
    @Published var text = "רגע. זאת באמת את? וואו, כמה התגעגעתי!"
    @Published var language = "he-IL"
    @Published var voice = "noa"
    @Published var level = 65.0
    @Published var dynamic = true
    @Published var status = "מוכן"
    @Published var listening = false
    @Published var active = false
    let sampler = StudioVoice.catalog
    private let machine = AVSpeechSynthesizer()
    private let engine = AVAudioEngine()
    private var player: AVAudioPlayer?
    private var utterance: AVSpeechUtterance?
    private var recognizer: SFSpeechRecognizer?
    private var recognition: SFSpeechRecognitionTask?
    private var request: SFSpeechAudioBufferRecognitionRequest?
    private var tapped = false
    private var generation = 0
    private var transfer: Task<Void, Never>?
    private lazy var client: URLSession = {
        let cfg = URLSessionConfiguration.ephemeral
        cfg.urlCache = nil
        cfg.httpCookieStorage = nil
        cfg.timeoutIntervalForRequest = 150
        cfg.timeoutIntervalForResource = 155
        return URLSession(configuration: cfg, delegate: LocalOnly(), delegateQueue: nil)
    }()
    override init() {
        super.init()
        machine.delegate = self
    }
    func stop(_ message: String = "נעצר") {
        generation += 1
        transfer?.cancel()
        transfer = nil
        utterance = nil
        machine.stopSpeaking(at: .immediate)
        player?.stop()
        player = nil
        if engine.isRunning { engine.stop() }
        if tapped { engine.inputNode.removeTap(onBus: 0); tapped = false }
        request?.endAudio()
        recognition?.cancel()
        recognition = nil
        recognizer = nil
        request = nil
        #if os(iOS)
        try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
        #endif
        active = false
        listening = false
        status = message
    }
    private func start(_ s: String) -> Int {
        stop(s)
        active = true
        return generation
    }
    private func setAudio(recording: Bool) throws {
        #if os(iOS)
        let audio = AVAudioSession.sharedInstance()
        if recording { try audio.setCategory(.record, mode: .measurement) }
        else { try audio.setCategory(.playback, mode: .spokenAudio) }
        try audio.setActive(true)
        #endif
    }
    func copy() {
        #if os(iOS)
        UIPasteboard.general.string = text
        #else
        NSPasteboard.general.clearContents()
        NSPasteboard.general.setString(text, forType: .string)
        #endif
        if !active { status = "הועתק" }
    }
    func device() {
        _ = start("מקריא בקול מערכת")
        guard !text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty else { stop("חסר טקסט"); return }
        guard let selected = AVSpeechSynthesisVoice(language: language) else { stop("יש להתקין קול מתאים בהגדרות"); return }
        do {
            try setAudio(recording: false)
            let line = AVSpeechUtterance(string: text)
            line.voice = selected
            line.rate = AVSpeechUtteranceDefaultSpeechRate * Float(0.89 + 0.0021 * level)
            line.pitchMultiplier = Float(0.95 + level * 0.001)
            utterance = line
            machine.speak(line)
        } catch { stop("אין אפשרות להפעיל שמע") }
    }
    nonisolated func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer, didFinish utterance: AVSpeechUtterance) {
        let key = ObjectIdentifier(utterance)
        Task { @MainActor [weak self] in
            if let line = self?.utterance, ObjectIdentifier(line) == key { self?.stop("מוכן") }
        }
    }
    nonisolated func audioPlayerDidFinishPlaying(_ player: AVAudioPlayer, successfully flag: Bool) {
        let key = ObjectIdentifier(player)
        Task { @MainActor [weak self] in
            if let p = self?.player, ObjectIdentifier(p) == key { self?.stop(flag ? "מוכן" : "לא ניתן לנגן") }
        }
    }
    private func play(_ clip: AVAudioPlayer) throws {
        try setAudio(recording: false)
        player = clip
        clip.delegate = self
        status = "מנגן"
        if !clip.play() { stop("לא ניתן לנגן") }
    }
    func preview() {
        _ = start("טוען את הדוגמה")
        let n = level < 28 ? 0 : level < 74 ? 1 : 2
        guard let url = Bundle.main.url(forResource: "\(voice)-0-\(n)", withExtension: "mp3", subdirectory: "NativeAssets")
            else { stop("דוגמה חסרה"); return }
        do { try play(AVAudioPlayer(contentsOf: url)) } catch { stop("הטעינה נכשלה") }
    }
    func render() {
        let id = start("מכין קול בשרת המקומי")
        guard !text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty && text.count <= 1600
            else { stop("נדרש טקסט באורך של עד 1,600 תווים"); return }
        let packet = SpeechRequest(text: text, voice: voice, level: Int(level), dynamic: dynamic)
        transfer = Task { [weak self] in
            guard let self else { return }
            do {
                var req = URLRequest(url: URL(string: "http://127.0.0.1:8765/v1/audio/speech")!)
                req.httpMethod = "POST"
                req.timeoutInterval = 150
                req.setValue("application/json", forHTTPHeaderField: "Content-Type")
                req.httpBody = try JSONEncoder().encode(packet)
                let (data, response) = try await client.data(for: req)
                guard id == generation else { return }
                guard let r = response as? HTTPURLResponse, r.statusCode == 200,
                    data.count <= 32 * 1024 * 1024, data.prefix(4) == Data("RIFF".utf8)
                    else { stop("השרת תפוס או לא הצליח להשלים את ההקראה"); return }
                try play(AVAudioPlayer(data: data))
            } catch { if id == generation { stop("יש לבדוק שהשרת המקומי פעיל") } }
        }
    }
    func dictate() {
        let id = start("מבקש הרשאת הכתבה")
        SFSpeechRecognizer.requestAuthorization { auth in
            Task { @MainActor [weak self] in
                guard let self, id == self.generation else { return }
                guard auth == .authorized else { self.stop("נדרשת הרשאת זיהוי דיבור"); return }
                let allowed = await AVCaptureDevice.requestAccess(for: .audio)
                guard id == self.generation else { return }
                guard allowed else { self.stop("נדרשת הרשאת מיקרופון"); return }
                self.beginDictation(id)
            }
        }
    }
    private func beginDictation(_ id: Int) {
        guard let service = SFSpeechRecognizer(locale: Locale(identifier: language)), service.isAvailable
            else { stop("שירות ההכתבה אינו זמין בשפה זו"); return }
        let r = SFSpeechAudioBufferRecognitionRequest()
        r.shouldReportPartialResults = true
        r.requiresOnDeviceRecognition = service.supportsOnDeviceRecognition
        let prefix = text.trimmingCharacters(in: .whitespacesAndNewlines)
        recognizer = service
        request = r
        do {
            try setAudio(recording: true)
            let mic = engine.inputNode
            let format = mic.outputFormat(forBus: 0)
            guard format.sampleRate > 0 && format.channelCount > 0 else { stop("המיקרופון אינו זמין"); return }
            mic.installTap(onBus: 0, bufferSize: 1024, format: format) { buffer, _ in r.append(buffer) }
            tapped = true
            recognition = service.recognitionTask(with: r) { [weak self] result, error in
                let words = result?.bestTranscription.formattedString
                let done = result?.isFinal == true
                let failed = error != nil
                Task { @MainActor [weak self] in
                    guard let self, self.generation == id else { return }
                    if let words, !words.isEmpty { self.text = (prefix.isEmpty ? "" : prefix + "\n") + words }
                    if done || failed { self.stop(done ? "מוכן" : "ההכתבה הסתיימה או שהקול לא זוהה") }
                }
            }
            engine.prepare()
            try engine.start()
            listening = true
            status = "מקשיב"
        } catch { stop("לא ניתן להפעיל הקלטה") }
    }
}

struct StudioView: View {
    @StateObject private var studio = Studio()
    @Environment(\.scenePhase) var phase
    @State private var credits = false
    private let ice = Color(red: 0.58, green: 0.95, blue: 0.85)
    var body: some View {
        ZStack {
            LinearGradient(colors: [Color(red:0.06,green:0.07,blue:0.13), .black], startPoint:.topLeading, endPoint:.bottomTrailing).ignoresSafeArea()
            ScrollView {
                VStack(alignment:.leading,spacing:18) {
                    Text("Genie Live").font(.largeTitle.bold())
                    Text("אולפן קולי  ·  עברית").foregroundStyle(ice)
                    TextEditor(text: $studio.text).font(.title3).frame(minHeight: 152)
                        .scrollContentBackground(.hidden).padding(10).background(.white.opacity(0.08),in:RoundedRectangle(cornerRadius:18))
                        .disabled(studio.listening).accessibilityLabel("טקסט להקראה ולתמלול")
                    LazyVGrid(columns: [GridItem(.flexible()), GridItem(.flexible())], spacing: 12) {
                        Button("הכתבה") { studio.dictate() }.buttonStyle(.borderedProminent).tint(ice).foregroundStyle(.black)
                        Button("קול המכשיר") { studio.device() }
                        Button("העתקה") { studio.copy() }
                        Button("ניקוי") { studio.stop("מוכן"); studio.text = "" }
                    }.buttonStyle(.bordered).controlSize(.regular)
                    Picker("שפת המכשיר",selection:$studio.language) {
                        Text("עברית").tag("he-IL"); Text("English").tag("en-US")
                    }.pickerStyle(.segmented)
                    Divider()
                    Picker("קול Genie",selection:$studio.voice) {
                        ForEach(studio.sampler) { v in Text(v.name).tag(v.id) }
                    }.pickerStyle(.menu)
                    Text("עוצמת הבעה · \(Int(studio.level))%")
                    Slider(value:$studio.level,in:0...100,step:1).accessibilityLabel("עוצמת הבעה")
                    Button("דוגמת געגוע · ללא אינטרנט") { studio.preview() }.buttonStyle(.bordered)
                    Toggle("הבעה דינמית בשרת המקומי",isOn:$studio.dynamic)
                    Button("הקראת הטקסט בשרת Genie המקומי") { studio.render() }.buttonStyle(.bordered)
                    Text("הכתבה וקול מערכת עשויים להשתמש בשירותי הרשת של המכשיר. הקראה דרך Genie דורשת שירות מקומי בפורט 8765.").foregroundStyle(.secondary)
                    HStack {
                        Link("לאולפן באתר",destination:URL(string:"http://127.0.0.1:8765")!)
                        Spacer()
                        Button("קרדיטים"){ credits = true }
                    }
                }.padding(20).frame(maxWidth:620,alignment:.leading)
            }
        }
        .safeAreaInset(edge:.bottom) {
            HStack {
                Text(studio.status).foregroundStyle(ice).accessibilityAddTraits(.updatesFrequently)
                Spacer()
                Button("עצירה") { studio.stop() }.buttonStyle(.borderedProminent).tint(.indigo).disabled(!studio.active)
            }.padding().background(.ultraThinMaterial)
        }
        .sheet(isPresented:$credits) {
            VStack {
                if let url = Bundle.main.url(forResource:"CREDITS",withExtension:"txt",subdirectory:"NativeAssets"),
                   let t = try? String(contentsOf:url,encoding:.utf8) {
                    ScrollView { Text(t).environment(\.layoutDirection,.leftToRight) }
                }
                Button("סגירה"){credits = false}
            }.padding().frame(minWidth:280,minHeight:320)
        }
        .onChange(of:phase) { if $0 == .background { studio.stop() } }
        .environment(\.layoutDirection,.rightToLeft).preferredColorScheme(.dark).tint(ice)
    }
}
@main
struct GenieApp: App {
    var body: some Scene { WindowGroup { StudioView() } }
}
