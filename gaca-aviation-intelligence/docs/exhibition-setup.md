# Exhibition screen setup

This note covers the machine behind an unattended exhibition screen running the presenter loop. The app side is described in the README under *Exhibition mode*.

## 1. Choose what to serve

- **Offline file (recommended for a stand).** Run `npm run build:offline` and copy `dist-offline/index.html` to the machine, for example `C:\exhibition\gaca.html` or `/opt/exhibition/gaca.html`. It needs no network and no server. The experts answer with the local engine.
- **Hosted app.** Serve `dist/` (`npm run build`). Use this only if the stand has a reliable network, or if a language model is configured (see *Connecting a language model*).

The address to open is the file or URL with the kiosk flag after `#/`, for example:

```
file:///C:/exhibition/gaca.html#/?kiosk=1&stories=hajj,vision&langs=ar,en
```

The screen shows Cloudera branding; add `&brand=gaca` for the provisional GACA wordmark.

## 2. Start Chrome in kiosk mode

Kiosk mode opens one full-screen window with no address bar, tabs or exit button. Chrome or Edge both work; the flags are the same.

```
chrome --kiosk --noerrdialogs --disable-session-crashed-bubble --disable-infobars \
  --autoplay-policy=no-user-gesture-required \
  --user-data-dir=/opt/exhibition/chrome-profile \
  "file:///opt/exhibition/gaca.html#/?kiosk=1"
```

- `--autoplay-policy=no-user-gesture-required` is needed only with `voice=1`, so narration can play without a click.
- A separate `--user-data-dir` keeps the stand's profile apart from anyone's own and avoids the "restore pages" prompt.
- For a 4K screen, set the operating system's display scaling to 200% so the 1920×1080 layout fills it. The app's text-size button (100/112/125%) also helps at a distance. Set it once without the kiosk flag: kiosk mode uses the saved size but saves nothing itself.

## 3. Start on boot and never sleep

**Windows**
- Settings → System → Power: screen and sleep to *Never*.
- Put a shortcut with the command above in `shell:startup`, or use *Assigned access* for a locked-down kiosk account.
- Turn off Windows Update restarts during exhibition hours (Settings → Windows Update → Active hours).

**macOS**
- System Settings → Lock Screen: *Turn display off* to *Never*; Energy: *Prevent automatic sleeping*.
- Add a login item that runs the command above (Chrome is at `/Applications/Google Chrome.app/Contents/MacOS/Google Chrome`).

**Linux**
- Disable screen blanking (`xset s off -dpms`, or the desktop's power settings).
- Start the command from an autostart entry or a systemd user service with `Restart=always`, so Chrome comes back if it ever exits.

## 4. Before the doors open

- Let it run one full rotation (about 8 minutes for Riyadh and Al Khobar in two languages) and watch each story once.
- Touch the screen: the tour should pause with a "Manual control" note, the bar should stay usable, and the tour should resume after the idle time.
- Check the sound level if `voice=1` is on, and that captions are readable from the visitor's distance.
- Leave a keyboard out of reach. To leave kiosk mode, press Alt+F4 (Windows, Linux) or Cmd+Q (macOS).
