"""Optional local check. Start PORT=8792 node scripts/serve.mjs in the repo.
Install Playwright for Python and its Chromium, then run python3 scripts/browser-smoke.py.
Set CHROMIUM_PATH to use a separate Chromium installation. No model calls.
"""
import os
from playwright.sync_api import sync_playwright, expect

origin = "http://127.0.0.1:" + str(int(os.getenv("PORT", "8792")))
failures = []


def smoke(browser, width, height):
    mobile = width < 600
    context = browser.new_context(viewport={"width": width, "height": height},
                                  is_mobile=mobile, has_touch=mobile, service_workers="block")
    context.route("**/*", lambda r: r.continue_() if r.request.url.startswith(origin + "/")
                  else r.abort())
    page = context.new_page()
    page.set_default_timeout(6000)
    page.on("pageerror", lambda err: failures.append(f"{width} uncaught {err}"))
    page.on("response", lambda res: failures.append(f"{width} HTTP {res.status} {res.url}")
            if res.status >= 400 else None)

    def layout(name):
        page.evaluate("() => document.fonts.ready")
        page.wait_for_timeout(200)
        view, total = page.evaluate("[innerWidth,document.documentElement.scrollWidth]")
        print(f"{width} {name} viewport {view}, document {total}")
        if view != width or total > view + 1:
            failures.append(f"{width} {name} width {view}, overflow {total - view}")

    page.goto(origin + "/")
    expect(page.locator("#talk")).to_have_attribute("aria-pressed", "true")
    for tab in ["studio", "pairs", "free", "talk"]:
        button = page.locator("#" + tab)
        button.click()
        expect(button).to_have_attribute("aria-pressed", "true")
        expect(page.locator('#tabs button[aria-pressed="true"]')).to_have_count(1)
        layout(tab)
    page.locator("#trialLink").click()
    page.wait_for_url(origin + "/trial.html")
    clips = page.locator("#markers button")
    expect(clips).to_have_count(6)
    layout("trial")
    # The six cue buttons play the recording, unlike the model benchmark button.
    player = page.locator("#player")
    for index in [0, 3]:
        clips.nth(index).click()
        expect(clips.nth(index)).to_have_class("current")
        start = player.evaluate("p => p.currentTime")
        page.wait_for_function("""start => {
          const p=document.querySelector('#player')
          return !p.paused && !p.error && p.readyState>=2 && p.currentTime > start+0.7
        }""", arg=start)
        end = player.evaluate("p => {p.pause();return p.currentTime}")
        print(f"{width} cue {index + 1} played {start:.2f}s to {end:.2f}s")
    context.close()


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"))
    print("Chromium", browser.version)
    for width, height in [(1440, 900), (360, 800)]:
        try:
            smoke(browser, width, height)
        except Exception as error:
            failures.append(f"{width} {error}")
    browser.close()
if failures:
    raise SystemExit("\n".join(failures))
print("PASS on both viewports")
