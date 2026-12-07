# homeassistant

Custom Home Assistant dashboard cards.

## Litter-Robot Card

A card for Whisker Litter-Robot units, using the built-in **Litter-Robot** integration.
It shows:

- the robot's status (ready, cleaning, cat detected, drawer full, faults and so on), with an animated illustration
- the waste drawer and litter levels, with warnings
- each of your cats: name, weight, visits today and when they last used the box (any number of cats)
- pet weight, when the robot was last seen, and the total number of cycles
- buttons to start a clean cycle, reset the drawer, and toggle the night light and panel lock

Tapping any value opens that entity's details.

### Install

1. Copy `www/litter-robot-card.js` to `/config/www/litter-robot-card.js` on your Home Assistant.
2. Go to **Settings → Dashboards → ⋮ → Resources → Add resource**:
   - URL: `/local/litter-robot-card.js?v=0.2.0`
   - Type: **JavaScript module**
3. Refresh the browser, then add the card to a dashboard. It's listed as **Litter-Robot Card** in the card picker.

When you update the file, bump the `?v=` number in the resource URL so browsers load the new version.

### Configuration

```yaml
type: custom:litter-robot-card
entity: vacuum.litter_robot_litter_box
```

Only `entity`, the robot's vacuum entity, is required. The card finds the robot's other entities on the same device by itself.

| Option | Default | Description |
|---|---|---|
| `entity` | required | The Litter-Robot vacuum entity |
| `name` | device name | Card title |
| `show_illustration` | `true` | Show the robot illustration |
| `show_stats` | `true` | Show pet weight, last seen and cycles |
| `show_controls` | `true` | Show the action buttons |
| `drawer_warning` | `80` | Waste drawer % at which the card warns |
| `litter_warning` | `20` | Litter level % at or below which the card warns |
| `cats` | none | Your cats; see below |
| `visits_period` | `today` | Count visits since midnight (`today`), or over the last N hours, e.g. `24` |
| `weight_tolerance` | 20% of each cat's weight | How far a reading can be from a cat's weight and still count as that cat |

If the card picks the wrong entity, or misses one, set it explicitly. Set an option to `none` to hide that item.

`waste_drawer_entity`, `litter_level_entity`, `pet_weight_entity`, `status_entity`, `last_seen_entity`, `total_cycles_entity`, `sleeping_entity`, `night_light_entity`, `panel_lockout_entity`, `reset_entity`

```yaml
type: custom:litter-robot-card
entity: vacuum.litter_robot_litter_box
name: Litter box
panel_lockout_entity: none
```

### Cats

List as many cats as you have. The card adds a row for each one with their name, weight, visits and last visit.

```yaml
type: custom:litter-robot-card
entity: vacuum.litter_robot_litter_box
cats:
  - name: Milo
    weight: 10.3
  - name: Luna
    weight: 13.4
  - name: Pepper
    weight: 7.8
    picture: /local/cats/pepper.jpg
```

The Litter-Robot doesn't know which cat used it, only what the cat weighed. The card reads the robot's pet weight history and assigns each visit to the cat whose weight is closest. Use the same unit as your pet weight sensor (lb or kg).

Each cat can have:

| Option | Description |
|---|---|
| `name` | Required. The cat's name |
| `weight` | The cat's approximate weight, used to tell the cats apart |
| `weight_entity` | A sensor with this cat's weight, if you have one, used instead of `weight` |
| `min_weight` / `max_weight` | A fixed weight range instead of the closest match. Useful when two cats weigh about the same |
| `tolerance` | Per-cat version of `weight_tolerance` |
| `picture` | Image URL for the avatar, e.g. a file in `/config/www/` served as `/local/...` |
| `icon` | An icon for the avatar instead of a picture, e.g. `mdi:cat` |
| `color` | Avatar colour, e.g. `"#ff8a65"` |

The weight shown is the median of that cat's readings in the period, so one odd reading doesn't throw it off. Visits whose weight doesn't match any cat are counted in a note under the list. These are usually partial weigh-ins, like a cat with its back paws outside the globe, or a new cat you haven't added yet.

Visits are counted from changes in the pet weight sensor. If the same cat goes twice in a row and weighs exactly the same both times, Home Assistant records no change, so that counts as one visit.

### Preview without Home Assistant

`dev/preview.html` renders the card with mock robots in light and dark themes, and the buttons work against the mock data. Serve the repo folder and open the page:

```bash
python3 -m http.server 8765
```

Then open <http://localhost:8765/dev/preview.html>.
