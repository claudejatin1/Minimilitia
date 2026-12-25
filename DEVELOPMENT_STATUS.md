# Development status

## Working and checked

Checked with 21 automated tests, and by playing in a headless desktop browser and a phone-sized touch browser. **Not yet checked on a real phone** (see below).

- **World:** 960 m island with 16 named places, enterable buildings, stairs, ladders, rooftops, river, lakes, beach, plus a separate jetpack arena. Doors, breakable crates, glass and explosive barrels. Day, sunset and morning light.
- **Movement:** walk, sprint, crouch, prone, slide, jump, double jump, vault, mantle, ladders, swimming, jetpack with fuel, parachute drop.
- **Combat:** 24 weapons, 15 attachments, recoil patterns, bullet travel and drop, damage per body part, three levels of vest and helmet, five healing items, four throwables, iron sights, red dots and scopes.
- **Vehicles:** jeep, pickup, buggy and motorcycle with seats, health and prediction for the driver.
- **Modes:** Team Deathmatch, Free For All, Mini Militia Arena, Battle Royale, Squad Royale, private rooms.
- **Multiplayer:** authoritative server, prediction, reconciliation, interpolation, lag compensation, matchmaking, room codes and links, reconnecting to a running match, rate limits and input validation.
- **Bots:** four skill levels, same rules as players, always labelled BOT. They loot, take cover, heal, throw grenades and use buildings.
- **Interface:** 3D menu, loadout, character editor, lobby, HUD, rotating minimap, full map with markers, drag and drop inventory, scoreboard, kill feed, end screen, spectating, chat, friends, profile, login.
- **Guns in a match:** tap a gun card or the switch button, tap a ground gun to pick it up or swap, and choose new guns for the next respawn from the pause menu. Defeated players drop their gun in every mode.
- **Touch:** multi-touch controls, layout editor, left-handed mode, aim assist, auto fire, gyroscope, vibration.
- **Graphics:** five presets and Auto with a device test, frame limit, dynamic resolution, step-by-step degradation, performance monitor.

## Pending

- Voice chat (and its volume slider).
- Animated emotes and victory animations. Emotes are speech bubbles for now.
- Kill cam replay. After dying you see your body, then spectate.
- Party system. Friends can join or be invited to a room, but there is no group that stays together across matches.
- Accounts live in one JSON file. More than one server process would need a shared database.

## Known limits

- **Real devices:** frame rate, heat, gyroscope direction and audio delay need testing on actual Android phones. The adaptive settings are written for 2 to 3 GB phones, but 60 FPS there is a goal, not a measured result.
- iPhones cannot lock landscape or hide the browser bars from a web page. Adding the game to the home screen helps.
- The first load is about 8 MB (textures, soldier model, physics engine). Later visits use the browser cache.
- One process is limited to 30 rooms by default. Hundreds of players need more processes behind a router that keeps each room on one of them. No load test has been run.
- Changing the graphics preset during a match applies to the next match.

## Next steps

1. Test on two or three real Android phones and tune the presets and touch sensitivity.
2. Balance weapons and bots from real matches.
3. Load test the server with many simulated clients.
4. Animated emotes, victory poses and kill cam.
5. Party system and voice chat.
