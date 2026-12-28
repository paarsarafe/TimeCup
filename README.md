# TimeCup

Choose a club or a national team. Set the year for each team. Play a match, a career, or a tournament.

## Play

Download the repository ZIP and extract it. Open **TimeCup.html** in Chrome or Edge. No installation is necessary.

Open Settings to change the camera or controls. Some player photos need an internet connection. The browser saves your progress on your device. The squad menu identifies nearby and undated records when a lineup is missing.

## Build the game

Install Node.js 22 or later. Run `npm run build` in this folder. The build reads the templates, scripts, data, and assets in `src/`. It replaces the five HTML game files.

| File | Edition |
| --- | --- |
| TimeCup.html | Main game |
| TimeCup-Seasons.html | Historical squads |
| TimeCup-1954.html | 1954 edition |
| TimeCup-iPhone-Touch.html | Touch controls |
| TimeCup-Lite-Touch.html | Smaller touch edition |

The SIUUUU edition has the same contents as the main game.

## Test

Install Chrome. Run `npm ci` and then `npm test`. The test checks national team selection, tournament draws, a historical player card, and match startup.

## Credits

See the data credits and photo links in the game. Third parties retain their rights to their photos, audio, and data. Check the terms for these materials before public distribution.
