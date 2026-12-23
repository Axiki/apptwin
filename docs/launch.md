# Launch copy (for review/use after public release)

I wanted to let people *try* a real app without spinning up a fake production backend or asking for a login.

AppTwin is an early open-source toolkit for building a demo API right next to your frontend. Instead of a fixed click-through, visitors choose what they want to do. The example is a little café: order any combination of items, switch to the kitchen, prepare them, and then watch the guest order update. It works with synthetic data, persists locally, and resets cleanly.

The engine is tiny, dependency-free and MIT-licensed. You write the synthetic routes yourself. It isn't an automatic clone tool and won't pretend to replace production auth or testing.

Try the café, then tell me the real workflow you'd want to turn into a demo. Maintainers and front-end developers especially: I would love your most difficult use case.

GitHub: https://github.com/Axiki/apptwin
