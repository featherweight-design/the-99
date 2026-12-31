# Precon prices and price alerts (approved R2, 2026-12-31)

A precon's page shows what the sealed box costs at the reader's store, and the reader can set a price to hear about. Approved on 2026-12-31 ("This LGTM"). Planned for January 20, hidden behind a switch until then.

Boards: `Main.dc.html` (the precon page), `Nauctis.dc.html` (decks named before their lists are out), `Alert.dc.html` (the sheet), `News.dc.html` (Wishlist, Home, push, and Settings), `Cases.dc.html` (other stores and other cases). Art is in `art/`. Canvas: https://claude.ai/artifact/2t4QygfvfsdbVxWXKvaLds

Every frame is the real component with sample cards. Store prices are from December 30 and 31. Prices in the news are examples.

## Calls (approved)

- **C1 The price box** takes the buy line's place on a precon's page: the store's lowest price, how many are for sale, what the cards inside cost bought one by one, Buy at the store, and the alert button. It follows the edition in view.
- **C2 All three stores.** The price, the buy link, and the alert follow the store in Settings, as card prices do. TCGplayer gives no count, so none is drawn.
- **C3 None for sale.** Mana Pool and TCGplayer show the last price and its day. Card Kingdom keeps a price on a box it has none of, so its line says what the box costs when they have it.
- **C4 Not listed at the reader's store.** The page stays as it is today, with the store search line.
- **C5 Decks named before release.** A named deck's tile and row show the regular edition's price and open a sheet with the price, Buy, and the alert, with a switch when there is a Premium Edition. A bell marks a deck with an alert.
- **C6 The alert** is a price, not a percent, because the lowest price jumps from day to day. The field starts about 10% under today's price.
- **C7 It goes off once** and is done. It also ends when the precon joins the collection.
- **C8 Alerts live** in a box at the top of Wishlist, which folds like the deck boxes. Pictures are 34x48 on a phone and 64x89 on desktop.
- **C9 The news** uses the price drops kind: a Home row and a push. Under 5 for sale, it says so. The Settings line becomes "A card you want gets cheaper, or a precon reaches your price."
