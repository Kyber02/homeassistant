# NFL Standings Card

![NFL standings card in light and dark themes](preview.png)

The whole NFL's standings, using the **Sports Live (ESPN)** integration. A switch at the top of the card changes between:

- **Divisions:** all eight divisions, with each team's wins, losses, win percentage and streak
- **Conferences:** the AFC and NFC by playoff seed, with a dashed line under the last playoff spot (seed 7)

Your team's row is highlighted. The card fits its width: wide cards show the divisions side by side, and narrow ones use team nicknames.

Tapping a team opens the standings sensor's details.

## Install

Install the collection with HACS, or manually; see [Installing](../../README.md#installing). This card comes with it.

The card reads the standings sensor from [Sports Live (ESPN)](https://github.com/andrejkurlovic/ha-sports-live). The same setup also gives the [NFL Scoreboard Card](../nfl-scoreboard-card/) its data.

1. In **HACS**, click **⋮ → Custom repositories**, add `https://github.com/andrejkurlovic/ha-sports-live` with the type **Integration**, then download **Sports Live (ESPN)** and restart Home Assistant.
2. Go to **Settings → Devices & services → Add integration → Sports Live (ESPN)**.
3. Choose **American Football (NFL)**, then **Follow a competition**, then the **NFL** competition.
4. Under **Sensors to create**, make sure **Matches** and **Standings** are ticked. Leave **Teams to track** empty.

This creates a standings sensor and a matches sensor for the scoreboard card. Their entity IDs are long and come from the entry's name, for example `sensor.american_football_nfl_national_football_league_kansas_city_chiefs_standings` and `…_matches`. Find them under **Settings → Devices & services → Sports Live (ESPN)**, or pick them in the card's visual editor, which lists only Sports Live sensors. Sports Live checks ESPN every 5 minutes by default; you can change that with **Configure** on the integration.

## Configuration

```yaml
type: custom:nfl-standings-card
entity: sensor.american_football_nfl_national_football_league_kansas_city_chiefs_standings
team: KC
```

| Option | Default | Description |
|---|---|---|
| `entity` | required | The Sports Live NFL standings sensor |
| `team` | none | Your team's abbreviation, e.g. `KC`, to highlight it |
| `view` | `division` | What the card shows first: `division` or `conference` |
| `conference` | `both` | Show `both` conferences, or only `AFC` or `NFC` |
| `show_toggle` | `true` | Show the Divisions / Conferences switch |
| `show_logos` | `true` | Show team logos. Turn off to show each team's abbreviation |
| `title` | `NFL standings` | Card title |

All of these can be set in the card's visual editor too.

For example, just your conference's playoff picture:

```yaml
type: custom:nfl-standings-card
entity: sensor.american_football_nfl_national_football_league_kansas_city_chiefs_standings
team: KC
view: conference
conference: AFC
show_toggle: false
```

### Notes

- ESPN lists the standings by conference, so the card knows which division each team is in. Within a division, teams are in the order of their playoff seed, which includes the NFL's tiebreakers.
- The playoff seeds come from ESPN. Before the season, or if ESPN leaves them out, the card orders teams by win percentage instead.

## Preview without Home Assistant

`preview.html` renders the card with a mock standings sensor in light and dark themes. See [Previewing a card](../../README.md#previewing-a-card) for how to open it.
