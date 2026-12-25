package live.genie.studio;

final class Delivery {
    private Delivery() {}
    static int band(int level) { return level < 28 ? 0 : level < 74 ? 1 : 2; }
    static float rate(int level) { return .89f + Math.max(0, Math.min(100, level)) * .0021f; }
    static float pitch(int level) { return .95f + Math.max(0, Math.min(100, level)) * .001f; }
    static String combine(String prefix,String text) {
        return (prefix.trim().isEmpty() ? "" : prefix.trim() + "\n") + text.trim();
    }
}
