# Notes belong to friends; meetups are disposable

Notes are the only thing in the app worth keeping; meetups exist only to trigger prompts. So a Note is owned by its Friend and carries its own **Spoke on** date, and its link to a Meetup is optional. Deleting a Meetup, or removing a Friend from one, turns the affected Notes into Standalone notes that keep the Meetup's date as their **Spoke on** date. Nothing cascades from Meetup to Note. **Last in touch** is therefore computed from past Meetups attended plus Standalone note dates, not from when notes were typed.

## Consequences

- `note` needs a `spoke_on` column (not in the original spec's data model), set from the Meetup when detached.
- The `meetup_id` foreign key on `note` is `ON DELETE SET NULL`, never cascade.
