# NFL Standings Card

![NFL standings card in light and dark themes](preview.png)

NFL standings using the **Sports Live (ESPN)** integration, for as much or as little of the league as you want:

- **Division:** one division, such as the AFC West, or all eight
- **Conference:** the AFC, the NFC or both, ordered by playoff seed, with a dashed line under the last playoff spot (seed 7)
- **League:** all 32 teams in one table, best record first

Each table shows wins, losses, win percentage and streak, plus ties when any team has one. Your team's row is highlighted.

Buttons at the top of the card switch between **Division**, **Conference** and **League**, and a dropdown picks which division or conference to show. Choose what the card opens on in its settings, or turn the buttons off to keep it fixed. The card fits its width: wide cards put tables side by side, and narrow ones use team nicknames or abbreviations.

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
| `view` | `division` | What the card shows first: `division`, `conference` or `league` |
| `division` | `all` | For the division view: one division, e.g. `AFC West`, or `all` |
| `conference` | `both` | For the conference view: `AFC`, `NFC` or `both` |
| `layout` | `table` | `table` or `compact`. `compact` shows short rows (rank, team, record, streak), puts the divisions side by side, and splits long lists into columns |
| `max_rows` | all | Teams to show in each table, e.g. `7` for the playoff spots. Your team is always shown |
| `max_height` | none | Height in pixels; the tables scroll inside the card past it |
| `show_controls` | `true` | Show the buttons and dropdown, so you can switch views on the card. Switching on the card doesn't change your saved settings |
| `show_logos` | `true` | Show team logos. Turn off to show each team's abbreviation |
| `title` | `NFL standings` | Card title |

All of these can be set in the card's visual editor too.

For example, just the AFC West:

```yaml
type: custom:nfl-standings-card
entity: sensor.american_football_nfl_national_football_league_kansas_city_chiefs_standings
team: KC
division: AFC West
show_controls: false
```

Your conference's playoff picture:

```yaml
type: custom:nfl-standings-card
entity: sensor.american_football_nfl_national_football_league_kansas_city_chiefs_standings
team: KC
view: conference
conference: AFC
```

The whole league in one table:

```yaml
type: custom:nfl-standings-card
entity: sensor.american_football_nfl_national_football_league_kansas_city_chiefs_standings
view: league
```

All eight divisions in about a third of the height:

```yaml
type: custom:nfl-standings-card
entity: sensor.american_football_nfl_national_football_league_kansas_city_chiefs_standings
team: KC
layout: compact
```

Only the teams in playoff position, plus yours:

```yaml
type: custom:nfl-standings-card
entity: sensor.american_football_nfl_national_football_league_kansas_city_chiefs_standings
team: KC
view: conference
max_rows: 7
```

### Making the card shorter

In a sections dashboard you can drag the card to any height; the tables then scroll inside it. In other dashboards, `max_height` does the same.

### Notes

- ESPN lists the standings by conference, so the card knows which division each team is in. Within a division, teams are in the order of their playoff seed, which includes the NFL's tiebreakers.
- In the league view, teams with the same record are ordered by their conference seed.
- The playoff seeds come from ESPN. Before the season, or if ESPN leaves them out, the card orders teams by win percentage instead.

## Preview without Home Assistant

`preview.html` renders the card with a mock standings sensor in light and dark themes. See [Previewing a card](../../README.md#previewing-a-card) for how to open it.
