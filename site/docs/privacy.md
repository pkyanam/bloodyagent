# Privacy

Source: https://bloodyagent.com/docs/privacy
All pages: https://bloodyagent.com/llms.txt

> What stays on the Mac and what leaves it, and when.

## Stays on the Mac

- **Speech.** Hex transcribes microphone audio locally with the Parakeet speech model.
- **Local commands.** Clear commands are decided by the local controller. They need no model server.
- **Practice.** Local previews with no actions and no screen capture.
- **Frame buffer.** One latest frame and up to four earlier samples stay in memory and are discarded on cancellation or exit. The clipped MP4 stays local.
- **Teammate workspace.** Plaintext on this Mac: directories mode 0700, `events.jsonl` mode 0600. Names separate context and do not isolate users. Use a separate account per person.

## Leaves the Mac

| What | When | Where |
| --- | --- | --- |
| Transcript, recent actions, JPEG of the main display | A free-form request with a provider configured | Your configured endpoint or OpenCode Go (`deepseek-v4.1-flash`) |
| Task and up to five ordered frames from the last two seconds | A visual step with MiMo video on | MiMo V2.6 Flash through OpenCode Go |
| Last frame, task, recent context and MiMo's description | The action request in the same visual step | DeepSeek V4.1 Flash through OpenCode Go |
| An entire MP4 file, including audio | You run `bloody video FILE.mp4` | MiMo V2.6 Flash through OpenCode Go |
| Current JPEG, task, recent actions, conversation context | You launch with `BLOODYAGENT_SKYCUA_URL` | That SkyCUA server |
| Role, notes, up to 12 recent messages, new request | Chat, post, handoff, routine or `ask` with a provider configured | Your provider, or the vendor CLI over stdin |
| Account and sandbox requests with your token | You run `bloody boat` | The Boat API |

Without Screen Recording permission there is no screen JPEG, and the model can only answer, ask a follow-up or propose opening an app. With MiMo video on, visual requests use OpenCode Go even when you chose another default provider. Each visual step makes two Go requests.

## Limits

- Interrupts can cancel a pending chain but cannot recall data already sent.
- Keep private material off the main display during Control, and keep secrets out of chat and memory.
- `memory forget` removes a note from active prompts. It does not erase events, replies or copies already sent to a provider.
- A model reply, handoff, routine or saved note is inert text. It cannot approve an operation.
- The app does not include SkyCUA weights or a training runtime. Model serving and training are external.
