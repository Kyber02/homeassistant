# NFL Scoreboard Card

![NFL scoreboard card in light and dark themes](preview.png)

Every NFL game this week, using the **Sports Live (ESPN)** integration:

- **Live** games first, with the quarter and clock (or halftime) and the TV network
- **Upcoming** games, grouped by day, with kickoff time and TV network
- **Final** scores, newest first, with the losing team dimmed

A summary at the top shows how many games are live, final and still to play. Your team's game comes first and is outlined. Wide cards show games in two or three columns.

An NFL week runs Thursday to Monday. The card's week starts at 6 AM on Tuesday, so Monday night's result stays on the board until Tuesday morning.

Tapping a game opens the matches sensor's details.

## Install

Install the collection with HACS, or manually; see [Installing](../../README.md#installing). This card comes with it.

The card reads the matches sensor from [Sports Live (ESPN)](https://github.com/andrejkurlovic/ha-sports-live). Set it up as described in the [NFL Standings Card's README](../nfl-standings-card/README.md#install): **Follow a competition**, the NFL, with the **Matches** sensor ticked. Use that matches sensor as the card's `entity`; the examples here call it `sensor.american_football_nfl_national_football_league_kansas_city_chiefs_matches`.

## Configuration

```yaml
type: custom:nfl-scoreboard-card
entity: sensor.american_football_nfl_national_football_league_kansas_city_chiefs_matches
team: KC
```

| Option | Default | Description |
|---|---|---|
| `entity` | required | The Sports Live NFL matches sensor |
| `team` | none | Your team's abbreviation, e.g. `KC`, to show its game first |
| `layout` | `grid` | `grid`, `list` or `ticker`. See [Layouts](#layouts) |
| `max_height` | none | Height in pixels; the games scroll inside the card past it |
| `show_upcoming` | `true` | Show games that haven't started |
| `show_final` | `true` | Show final scores |
| `show_records` | `true` | Show each team's record |
| `show_logos` | `true` | Show team logos. Turn off to show coloured badges with each team's abbreviation |
| `title` | `Around the league` | Card title |

All of these can be set in the card's visual editor too.

### Layouts

- **`grid`** gives each game a tile, with a heading for each day. Tiles sit two or three to a row on wider cards.
- **`list`** gives each game one line, away team on the left and home team on the right, with upcoming games together under one heading. It's about half as tall as the grid.
- **`ticker`** puts every game in one row of small tiles that scrolls sideways: live games first, then upcoming, then finals. It's the shortest; it works best as a full-width card.

```yaml
type: custom:nfl-scoreboard-card
entity: sensor.american_football_nfl_national_football_league_kansas_city_chiefs_matches
team: KC
layout: ticker
```

### Making the card shorter

In a sections dashboard you can drag the card to any height; the games then scroll inside it. In other dashboards, `max_height` does the same.

### Notes

- Sports Live checks ESPN every 5 minutes by default, so live scores can be a few minutes behind. You can shorten it to 1 minute with **Configure** on the integration.
- Sports Live keeps the 20 most recent final scores, which is more than a full week of games.

## Preview without Home Assistant

`preview.html` renders the card with a mock matches sensor in light and dark themes. See [Previewing a card](../../README.md#previewing-a-card) for how to open it.
