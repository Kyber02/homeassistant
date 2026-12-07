# Litter-Robot Card

![Litter-Robot card in light and dark themes](preview.png)

A card for Whisker Litter-Robot units, using the built-in **Litter-Robot** integration.
It shows:

- the robot's status (ready, cleaning, cat detected, drawer full, faults and so on), with an animated illustration
- when the robot is in its sleep window, a "Sleeping until …" line under its name
- the waste drawer and litter levels, with warnings
- each of your cats with their Whisker photo, weight, visits today and last visit; found automatically from the Whisker app
- when the box was last used, total visits today, and the total number of cycles
- buttons to start a clean cycle, reset the drawer, change the night light (Off, On or Auto on the Litter-Robot 4 and 5), and lock the panel

Tapping any value opens that entity's details.

## Install

Install the collection with HACS, or manually; see [Installing](../../README.md#installing). This card comes with it.

## Configuration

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
| `show_stats` | `true` | Show last used, visits and cycles |
| `show_controls` | `true` | Show the action buttons |
| `show_cats` | `true` | Show the cats |
| `drawer_warning` | `80` | Waste drawer % at which the card warns |
| `litter_warning` | `20` | Litter level % at or below which the card warns |
| `cats` | every cat from Whisker | Your cats; see below |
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

### Total cycles

The integration creates a **Total cycles** sensor but leaves it disabled. To show it on the card, go to **Settings → Devices & services → Litter-Robot**, open your robot, select the **Total cycles** entity, click the ⚙ (settings) icon and turn on **Enabled**.

### Sleeping

If sleep mode is on in the Whisker app, the card shows **Sleeping until …** under the robot's name during the sleep window, when the robot won't clean automatically. It works this out from the robot's **Sleep mode start time** and **Sleep mode end time** sensors. If you've enabled the integration's **Sleeping** sensor, which is disabled by default, the card uses that instead.

### Last used

With cats shown, the card shows when the box was last used, based on the cats' visits. Without cats, it shows the robot's **Last seen** sensor instead. That's when Whisker's cloud last heard from the robot, which can be days old.

## Cats

The card shows a row for each cat with their photo, name, weight, visits today and last visit.

### Cats from the Whisker app (automatic)

If your cats have profiles in the Whisker app, the Litter-Robot integration creates a device for each one. The card finds them by itself, so you don't need to list your cats. From each cat's device it uses:

- **Photo:** the cat's picture from the Whisker app
- **Visits today:** Whisker's own count
- **Weight:** the cat's weight sensor

To change how a cat looks or which entities it uses, list it under `cats` with the same name it has in Whisker. Once you list cats, the card shows only those.

```yaml
type: custom:litter-robot-card
entity: vacuum.litter_robot_litter_box
cats:
  - name: Kylo
    color: "#ff8a65"
  - name: Sprite
    picture: /local/cats/sprite.jpg   # use your own photo instead of Whisker's
```

To hide the cats, set `cats: none` or `show_cats: false`.

### Cats without Whisker profiles

For a cat without a Whisker profile, give it an approximate weight. The Litter-Robot doesn't know which cat used it, only what the cat weighed, so the card reads the robot's pet weight history and assigns each visit to the cat whose weight is closest. Use the same unit as your pet weight sensor (lb or kg).

```yaml
cats:
  - name: Milo
    weight: 10.3
  - name: Luna
    weight: 13.4
    picture: /local/cats/luna.jpg
```

For these cats, the weight shown is the median of their readings in the period, so one odd reading doesn't throw it off. Visits whose weight doesn't match any cat are counted in a note under the list. These are usually partial weigh-ins, like a cat with its back paws outside the globe. If the same cat goes twice in a row and weighs exactly the same both times, Home Assistant records no change, so that counts as one visit.

### Cat options

| Option | Description |
|---|---|
| `name` | Required. The cat's name. For Whisker cats, it must match the name in the app |
| `picture` | Image URL for the avatar, used instead of the Whisker photo, e.g. a file in `/config/www/` served as `/local/...` |
| `icon` | An icon for the avatar when there's no photo, e.g. `mdi:cat` |
| `color` | Avatar colour when there's no photo, e.g. `"#ff8a65"` |
| `weight` | Approximate weight, for matching visits by weight |
| `min_weight` / `max_weight` | A fixed weight range instead of the closest match. Useful when two cats weigh about the same |
| `tolerance` | Per-cat version of `weight_tolerance` |
| `weight_entity` | Weight sensor to use. Found automatically for Whisker cats |
| `visits_entity` | Visits sensor to use. Found automatically for Whisker cats |
| `image_entity` | Photo (image) entity to use. Found automatically for Whisker cats |

Set any of the three `_entity` options to `none` to stop the card using it. If a photo fails to load, the card shows the cat's initial instead.

## Preview without Home Assistant

`preview.html` renders the card with mock robots and cats in light and dark themes, and the buttons work against the mock data. See [Previewing a card](../../README.md#previewing-a-card) for how to open it.
