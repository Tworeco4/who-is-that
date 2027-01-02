# Who Is That (version 14)

A camera web app for iPhone Safari: https://tworeco4.github.io/who-is-that/

It shows face outlines, IDs, names of people who agreed, eye and iris tracking, blinks, gaze,
body boxes, movement rules and short-term movement prediction. **It cannot tell whether anyone is lying**, and movement alone
cannot show intent or danger. It never contacts anyone or does anything on its own.

## Files
| File | Job |
|---|---|
| `index.html` | Screen, names, smoothing, blink and gaze observations, movement rules, prediction |
| `eyes-worker.js` | Finds faces, outlines, eyes and irises (fast loop, in a Web Worker) |
| `slow-worker.js` | Names (face number-codes), mood, age, bodies, objects (slower Web Worker) |
| `models/` | MediaPipe face, mesh and iris models in TensorFlow.js form, plus body and object models |

MediaPipe's newer Face Landmarker package was considered. This version uses the TensorFlow.js
copies of MediaPipe's FaceMesh and Iris models, which could be tested while building.

## Setup
Needs iOS 16.4 or later. Open the link in Safari and wait for **Ready. (version 14)**. The first
load downloads the models, so use Wi-Fi. Tap **Start**, then **Allow**.
If the camera is blocked: Settings, Apps, Safari, Camera, then reload.
The app does not ask for the microphone.

**People** adds someone: name, 3 to 5 photos, consent box. People saved before version 12 show as
"Unknown" until you tap **They agreed** (only if they did).

## The screen
- Colored outline and **#ID**: one per face. A face missing for more than about a second gets a new
  ID. A saved person gets their ID and color back once recognized.
- **Stats**: eye direction, blinks per minute, and the last minute as graphs. Observations only.
- **Yellow arrows**: where a moving face or joint may be shortly, if it keeps going the same way.
  A small arrow from an iris shows which way the eye is turned.
- **Settings**: eye outlines, prediction, body boxes, joints, actions, alert sensitivity.

## Testing speed
1. Open **Stats** and read the bottom line: eye updates per second and milliseconds.
2. Note it with 1, 2, 3 and 5 faces. Under about 8 updates a second, quick blinks will be missed.
3. If slow: turn off action guesses, joints and body boxes in Settings, close other apps, let the phone cool.
4. Use it for 5 minutes and check it does not slow down or reload.

## Testing several faces (only with people who agreed)
| Try | Wanted |
|---|---|
| 2 to 5 people side by side | Each has its own color and ID |
| Move around without crossing | IDs stay the same |
| Cross in front of each other | No name moves to the wrong person |
| Step out for 3 seconds, return | New ID; saved people get their old one after recognition |
| Saved and unsaved person together | Only the saved one is named |
| Remove a saved person | Name disappears |

## Testing eyes
- Blink 10 times slowly while someone counts, then compare with the rise in the graph.
- Look left, right, up, down without turning your head; check the words match the screen.
- Try glasses, dim light and a turned head.

## Testing movement rules
**Never fall on purpose.** Wave, dance, squat and walk (should stay green), then a quick arm swing
in empty space and a controlled step lunge (should turn red). Keep "Body joints" on to see why.

## What has been tested
In a desktop Chromium browser with test photos and video: four moving faces kept their IDs through a
0.6 s gap, one got a new ID after 4 s, only the saved person was named, and simulated blinks were
counted correctly. **Not tested on an iPhone or in Safari, or with real blinking or real movements.**

## Limits
- Up to 5 faces. Small, turned or covered faces may be missed, and eyes need a close face.
- Crossing faces can swap IDs; a name can stay on the wrong face for a few seconds.
- Gaze is the iris position inside the eye, not what someone is looking at. Up and down is weakest.
- Predictions assume movement continues, so they miss stops and turns.
- Mood, age, action and face matching can be wrong.
- The camera stops when you leave the page.

## Why there is no lie detector
- DePaulo et al. 2003: https://pubmed.ncbi.nlm.nih.gov/12555795/
- Bond & DePaulo 2006: https://pubmed.ncbi.nlm.nih.gov/16859438/
- Sporer & Schwandt 2007: https://forschung.uni-giessen.de/converis/portal/detail/Publication/1130301335?lang=en_GB
- Wiseman et al. 2012: https://pmc.ncbi.nlm.nih.gov/articles/PMC3394779
- Vrij (SPSP): https://spsp.org/news-center/blog/vrij-wealth-detect-lies-speech
- Brennen & Magnussen 2020: https://pmc.ncbi.nlm.nih.gov/articles/PMC7767987
- Luke 2019: https://pubmed.ncbi.nlm.nih.gov/31173537/
- National Research Council 2003: https://www.nationalacademies.org/read/10420/chapter/10
- US GAO 2013: https://www.gao.gov/products/GAO-14-159
- Denault et al. 2020: https://www.redalyc.org/journal/3150/315062345001/html/

## Privacy
Video is processed on the phone; no footage or stats are stored or uploaded. The app downloads its
code and models. Saved in this browser only: names, face number-codes, and who agreed.

## Laws to check (not legal advice)
- **Illinois (BIPA):** informed written release from the person (an electronic signature can count).
  Your own tick in a box is not their signature.
- **Texas:** notice and consent for commercial capture.
- **State privacy laws** often require opt-in consent from covered businesses, including Louisiana
  and Oklahoma from January 2027. Connecticut added facial recognition rules in October 2026.
- **New York City:** notice rules for some businesses using biometrics.
- **Hidden viewing or recording** in private places can be a crime (e.g. New York Penal Law 250.45).
- **EU and UK:** face recognition data is specially protected. The EU bans emotion recognition at work
  and in education (medical and safety exceptions).
- **Children:** get a parent's permission. **Venues** may ban filming.
