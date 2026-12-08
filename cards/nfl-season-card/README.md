# NFL Season Card

![NFL season card in light and dark themes](preview.png)

Your team's season at a glance, using the **Sports Live (ESPN)** integration:

- the team's **record**, its **place in the division** and current **streak**
- its **playoff seed** in the conference, greyed out when it's outside the top 7
- the **last 5 results** as a strip of wins and losses
- the **next 3 games**, with kickoff times and TV networks
- the **live score** while a game is on

Tapping the card opens the schedule sensor's details.

## Install

Install the collection with HACS, or manually; see [Installing](../../README.md#installing). This card comes with it.

The card reads a team schedule sensor from [Sports Live (ESPN)](https://github.com/andrejkurlovic/ha-sports-live), and the league standings sensor for the division place, seed and streak.

1. Set up Sports Live for the NFL as described in the [NFL Standings Card's README](../nfl-standings-card/README.md#install).
2. To add your team, open **Settings → Devices & services → Sports Live (ESPN)**, click **Configure** on the NFL entry, and pick your team under **Teams to track**. You can also do this while you first set it up.

That adds **schedule**, **full schedule** and **next match** sensors for the team. Use the one ending in `_schedule`, not `_full_schedule`: it has the team's season, while the full schedule sensor's list of games is empty for the NFL.

## Configuration

```yaml
type: custom:nfl-season-card
entity: sensor.american_football_nfl_national_football_league_kansas_city_chiefs_kansas_city_chiefs_schedule
```

Use your schedule sensor's entity ID; the visual editor lists only Sports Live sensors.

| Option | Default | Description |
|---|---|---|
| `entity` | required | The Sports Live **schedule** sensor for your team |
| `standings_entity` | found automatically | The Sports Live NFL standings sensor. Set it if you have more than one, or to `none` to leave out the division place, seed and streak |
| `team` | found automatically | Your team's abbreviation, e.g. `KC`. Only needed if the card picks the wrong team |
| `layout` | `full` | `full` or `compact`. See [Layouts](#layouts) |
| `recent` | `5` | How many recent results to show. `0` hides them |
| `upcoming` | `3` | How many upcoming games to show. `0` hides them |
| `title` | team name | Card title |

### Layouts

- **`full`** shows the record, recent results and the next games. When the card is wider than about 600 px, the three sit side by side.
- **`compact`** shows the record, the recent results without labels, and only the next game, on one line.

```yaml
type: custom:nfl-season-card
entity: sensor.american_football_nfl_national_football_league_kansas_city_chiefs_schedule
layout: compact
```

### Notes

- Without a standings sensor, the card still shows the record (from the latest game) and the division, but not the place, streak or seed.
- The division place is ordered by playoff seed, which includes the NFL's tiebreakers.
- Preseason games are left out of the record and the recent results.
- The card doesn't show a playoff "magic number", because ESPN doesn't provide one and working it out needs every tiebreaker.

## Preview without Home Assistant

`preview.html` renders the card with a mock schedule and standings in light and dark themes: a normal week, a live game, and no standings sensor. See [Previewing a card](../../README.md#previewing-a-card) for how to open it.
