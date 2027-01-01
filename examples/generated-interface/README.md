# Generated interface showcase answers (data)

These are the eight showcase answers as validated A2UI 1.0 JSON Lines streams
for the catalog in `docs/generated-interface.md`. They are data only — visual
drawing and styling belong to the design lead.

| File | Showcase |
| --- | --- |
| `01-flights.jsonl` | Flight options to compare, with a list choice and Hold/Share actions |
| `02-expenses.jsonl` | Sortable expense table with total and review action |
| `03-weekly-plan.jsonl` | Weekly plan checklist with progress and save action |
| `04-deploy-status.jsonl` | Deploy status steps with a live `updateDataModel` update |
| `05-poll.jsonl` | Lunch poll with segmented choice, Vote action and result |
| `06-budget.jsonl` | Budget bar chart bound to data and a dining slider |
| `07-review-diff.jsonl` | Diff to review with Accept and Reject actions |
| `08-callback-form.jsonl` | Short call-back form with name, email, date and note |
| `catalog.jsonl` | One valid stream exercising every catalog component |

Every file is parsed by `bloody ui-text FILE` for a readable text version and
checked by `genui_tests.blood` (valid schema, data bindings, actions and
rendered text).
