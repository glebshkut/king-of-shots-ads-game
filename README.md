# Alderwatch · A KingShot ads–inspired tower defense game

**[Play Alderwatch in your browser](https://glebshkut.github.io/king-of-shots-ads-game/)** · Free on phone and desktop · No account, ads or purchases

I saw a KingShot ad where a king rode out to defend a village. What caught my eye was the trip back. The king came home with a stack of helmets, traded them for gold and spent it on another tower just in time for the next attack. I downloaded the game because I wanted to play that part. The game I tried was different, so I made Alderwatch.

Ride between two river crossings. Pick up the helmets that raiders drop, build up an economy and decide where to send your defenders. Every minute brings a stronger wave. How many dawns can your village survive?

## Get started

- Tap the ground to ride or drag to steer. On desktop, use **WASD** or the arrow keys.
- Ride over helmets. Tap the helmet counter to visit the striped market.
- Tap a building marker to ride there and build. Press **E** beside a site on desktop.
- Your rider fires automatically. Use the three-arrow button or press **Space** for a volley.
- Hire collectors and traders under **Workers**. Recruit guards, sky archers and winged lancers at the **Barracks**.
- Pause for help or press **Esc**. Your browser saves your village locally.

## Questions about the KingShot ads

### Is there an actual game like the KingShot ads?

If you want to ride a horse, collect helmets and defend a growing town, [play Alderwatch here](https://glebshkut.github.io/king-of-shots-ads-game/). If you came looking for the Steam game people mention in [the KingShot ad discussion on Reddit](https://www.reddit.com/r/KingShot/comments/1k3zter/whats_up_with_the_ads_for_this_game/), that’s [Thronefall by GrizzlyGames](https://store.steampowered.com/app/2239150/Thronefall/).

### What game does the KingShot ad look like? Is it Thronefall?

The mounted ruler and the choice between earning income and defending your town remind me of [Thronefall](https://store.steampowered.com/app/2239150/Thronefall/). You build during daylight and fight at night in that game. I made Alderwatch as a browser alternative with continuous raids, a helmet trade and a village you can keep growing.

### Why did KingShot feel different from the ad?

I expected to spend most of my time on horseback defending bridges. [Century Games’ description on Google Play](https://play.google.com/store/apps/details?id=com.run.tower.defense) covers a much broader game, including assigning jobs to survivors, forming alliances and competing with other players. The [UK Advertising Standards Authority’s review of three ads](https://www.asa.org.uk/rulings/century-games-pte-ltd.html) also describes the distinction between a particular invasion mode and the wider game.

### Is King of Shot the same as KingShot? Is this the official game?

“King of Shot” and “King Shot” are common ways to search for **Kingshot**, the mobile strategy game from Century Games. Alderwatch is an independent, unofficial game with its own world, models, sounds and rules. It has no affiliation with Kingshot or Thronefall.

### Can I play on a phone? Does it have ads or in-app purchases?

Open the [play link](https://glebshkut.github.io/king-of-shots-ads-game/) in a browser with WebGL 2. Alderwatch has no ads, payment prompts or paid upgrades. You earn every coin in the game. The [separate Kingshot app](https://play.google.com/store/apps/details?id=com.run.tower.defense) lists in-app purchases. That listing alone doesn’t establish whether every player sees in-game ads.

### How can I see fewer KingShot ads on YouTube?

Open the ad’s **More** or **Info** menu and choose **Block ad** when available. That setting applies to the particular ad. [Google’s My Ad Center guide](https://support.google.com/My-Ad-Center-Help/answer/12155764?hl=en) explains the options for ads and brands.

## Run locally

From the repository directory, start a static web server.

```sh
python3 -m http.server 8080 --bind 127.0.0.1
```

Open [localhost on port 8080](http://127.0.0.1:8080/). The repository includes Three.js, so there is no build step. The hosted game and a local server keep separate saves.
