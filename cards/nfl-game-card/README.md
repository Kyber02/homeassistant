# NFL Game Card

![NFL game card in light and dark themes](preview.png)

A game-day card for your NFL team, using the **Team Tracker** integration. It changes with the game:

- **Before kickoff:** home or away, the TV network, both teams with their records, a countdown to kickoff, and the spread, over/under and location
- **Live:** the quarter and clock, the score with who has the ball and each team's timeouts, the down and distance, the last play, a field showing the line of scrimmage and the first-down line, and the win probability
- **Final:** win, loss or tie, the final score, and your team's record
- **Bye week:** a short note that there's no game this week

When your team scores during a live game, the card glows in your team's colours for a few seconds.

Tapping the card opens the sensor's details.

## Install

Install the collection with HACS, or manually; see [Installing](../../README.md#installing). This card comes with it.

The card reads a [Team Tracker](https://github.com/vasqued2/ha-teamtracker) sensor, so you need that integration too:

1. In **HACS**, search for **Team Tracker**, download it, and restart Home Assistant.
2. Go to **Settings → Devices & services → Add integration → Team Tracker**.
3. Choose the **NFL** league and enter your team's abbreviation, for example `KC` for the Chiefs.

This creates a sensor such as `sensor.chiefs`. Add one for each team you want to follow.

## Configuration

```yaml
type: custom:nfl-game-card
entity: sensor.chiefs
```

| Option | Default | Description |
|---|---|---|
| `entity` | required | A Team Tracker sensor |
| `layout` | `full` | `full` or `compact`. See [Layouts](#layouts) |
| `show_logos` | `true` | Show team logos. Turn off to show coloured badges with each team's abbreviation |
| `show_field` | `true` | Show the field with the line of scrimmage during a live game |
| `show_last_play` | `true` | Show the last play during a live game |
| `show_win_probability` | `true` | Show the win probability during a live game |
| `show_odds` | `true` | Show the spread and over/under before kickoff |
| `celebrate` | `true` | Make the card glow when your team scores |

All of these can be set in the card's visual editor too.

### Layouts

- **`full`** shows everything. When the card is wider than about 560 px, for example full width in a sections dashboard, the details sit beside the score instead of under it, so the card is about half as tall.
- **`compact`** shows a line for each team with the score, and one line underneath: the countdown, time and stadium before kickoff, the down and distance and win probability during the game, or the date and stadium after it.

```yaml
type: custom:nfl-game-card
entity: sensor.chiefs
layout: compact
```

### What the card can't show

The card only shows what Team Tracker provides. That means there's no score by quarter, and no next game after a final. Team Tracker switches to the next game a day or so after the last one ends.

The field is worked out from the down and distance text, such as "2nd & 6 at DEN 34". When that's missing, for example between plays or at halftime, the field is hidden. Your team's end zone is always on the left.

## Flash the lights when your team scores

The card's glow only shows on your dashboard. To flash your lights as well, add an automation like this one. It uses `light.living_room`; change it to your own light.

```yaml
alias: Chiefs score
triggers:
  - trigger: state
    entity_id: sensor.chiefs
    attribute: team_score
conditions:
  - condition: state
    entity_id: sensor.chiefs
    state: "IN"
  - condition: template
    value_template: >
      {{ trigger.from_state.attributes.team_score is not none and
         trigger.to_state.attributes.team_score | int(0) > trigger.from_state.attributes.team_score | int(0) }}
actions:
  - repeat:
      count: 3
      sequence:
        - action: light.turn_on
          target:
            entity_id: light.living_room
          data:
            rgb_color: [227, 24, 55]
            brightness: 255
        - delay: 0.6
        - action: light.turn_on
          target:
            entity_id: light.living_room
          data:
            rgb_color: [255, 184, 28]
        - delay: 0.6
```

Team Tracker updates every few seconds during a game, but the TV broadcast is often behind, so the lights may flash before you see the play.

## Preview without Home Assistant

`preview.html` renders the card with mock Team Tracker sensors for each stage of a game, in light and dark themes. Its **Score a touchdown** button adds a score to the live game so you can see the glow. See [Previewing a card](../../README.md#previewing-a-card) for how to open it.
