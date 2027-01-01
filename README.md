# Who Is That

A camera web app for iPhone. Open it at https://tworeco4.github.io/who-is-that/

**Movement alone cannot prove intent or danger.** A red box only means a simple rule matched.
The app never contacts anyone, sounds an alarm or does anything on its own.

## Setup
1. Open the link in Safari. Check the top says **Ready. (version 12)**.
2. Add people who agreed: name, 3 to 5 photos, tick the consent box, **Add person**.
3. Tap **Open camera** and allow access. Prop the phone so it stays still.
4. Optional: Safari's Share button, then **Add to Home Screen**.

## Camera permission
Tap **Allow** when Safari asks. If you blocked it: Settings, Apps, Safari, Camera
(older iOS: Settings, Safari, Camera), choose **Ask** or **Allow**, then reload.
The app does not ask for the microphone.

## What you see
| On screen | Meaning |
|---|---|
| Green box | A person |
| Red box + "Rule: ..." | A movement rule matched |
| White lines | Body joints |
| Yellow dashed lines | Where moving joints may be in 0.3 seconds |
| Red name / "Unknown" | A saved person / anyone else |
| Cyan outline, pink dot | Eyes and estimated pupil |

## The movement rules
Speeds are measured in torso lengths per second, at medium sensitivity.

| Rule | Matches when |
|---|---|
| Rapid arm swing | A wrist moves faster than 4 relative to its shoulder |
| Lunge or fast rush | The body moves sideways faster than 3.2, or grows quickly (coming closer) |
| Sudden fall | A drop faster than 2, then the body is tipped over or wider than tall |

## Fewer false alarms
- Raise **Checks in a row** (more certain, but misses quick movements).
- Lower **Alert sensitivity**.
- Keep the phone still: camera movement looks like people moving.
- Keep whole bodies in view, in good light.

## Testing plan
Only test with people who agreed, in a clear space. **Never fall on purpose.**
Do each action 10 times, write down how often the box turns red, then change one setting and repeat.

| Action | Wanted |
|---|---|
| Stand still, sit, talk | Green |
| Wave, clap, stretch | Green |
| Dance, jumping jacks, squats | Green (may turn red: note it) |
| Walk across, then toward the camera | Green |
| Quick arm swing in empty space | Red: arm swing |
| Quick, controlled step lunge | Red: lunge |
| Lower yourself onto a bed or thick mat, only if safe | Note the result |

Also test: someone not saved shows "Unknown"; remove a saved person and check their name disappears;
try look-alike relatives; try dim light and glasses.

## Known limits
- The phone checks only a few times a second, so brief movements can be missed.
- The rules were tested with made-up joint positions, not validated on real incidents. Do not rely on
  this for safety, security or medical fall detection.
- Exercise, play, dancing, running or a moving camera can turn the box red.
- Hidden limbs, loose clothing and crowds reduce accuracy. At most 6 bodies; people can be mixed up
  when they cross.
- Pupil position is a rough estimate. It needs a close face and struggles with glare, eye makeup,
  glasses or turned heads. It does not tell what someone is looking at or thinking.
- Face matching can be wrong. Mood, action and age labels are unreliable guesses.
- The camera stops when you leave the page.

## Privacy
- Video is processed on the phone. Nothing is recorded or uploaded. The app downloads its code and
  models from the internet.
- Saved: names and face number-codes (not photos), in this browser only. **Remove** deletes a person.

## Laws to check (not legal advice)
- **Biometric laws.** Illinois (BIPA) requires written consent before collecting face geometry.
  Texas and Washington have their own laws, mainly about commercial use. Many other state privacy laws
  treat face data as sensitive. A tick box is not a signed consent.
- **New York City** requires certain businesses using biometrics to post notices.
- **Hidden viewing or recording** is a crime in many places, for example New York Penal Law 250.45.
  Never use it in bathrooms, bedrooms, changing rooms or other private places.
- **Outside the US:** the EU and UK treat face recognition data as specially protected, and the EU
  bans emotion recognition at work and in schools.
- **Children:** get a parent's permission.
- **Venue rules:** workplaces, schools, shops and events may ban filming.
