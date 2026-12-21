# League imagery

Real stadium imagery from Wikimedia Commons only. No club crests, player photos or broadcast stills. Images are lazy per league pack: load only the selected or visible league, never all packs upfront. Attribution below must be surfaced in-game (credits/Data Lab) and retained with the files.

| League | Subject | File | Licence | Author | Source |
|---|---|---|---|---|---|
| PL Premier League | Wembley Stadium, London | `art/leagues/pl.webp` (129714 B) | [CC0](http://creativecommons.org/publicdomain/zero/1.0/deed.en) | Jordan Reay | [File:Wembley Stadium (49788926648).jpg](https://commons.wikimedia.org/wiki/File%3AWembley_Stadium_%2849788926648%29.jpg) |
| CH Championship | Elland Road, Leeds | `art/leagues/ch.webp` (53976 B) | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0) | Mtaylor848 | [File:Elland Road (11th August 2023) 013.jpg](https://commons.wikimedia.org/wiki/File%3AElland_Road_%2811th_August_2023%29_013.jpg) |
| ES La Liga | Santiago Bernabéu, Madrid | `art/leagues/es.webp` (184570 B) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0) | Zoser | [File:Estadio Santiago Bernabéu Madrid.jpg](https://commons.wikimedia.org/wiki/File%3AEstadio_Santiago_Bernab%C3%A9u_Madrid.jpg) |
| DE Bundesliga | Signal Iduna Park, Dortmund | `art/leagues/de.webp` (109546 B) | [CC BY-SA 3.0 de](https://creativecommons.org/licenses/by-sa/3.0/de/deed.en) | Arne Müseler / www.arne-mueseler.com | [File:Signal iduna park stadium dortmund 1.jpg](https://commons.wikimedia.org/wiki/File%3ASignal_iduna_park_stadium_dortmund_1.jpg) |
| IT Serie A | Stadio Giuseppe Meazza, Milan | `art/leagues/it.webp` (81478 B) | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0) | Prelvini | [File:Stadio Giuseppe Meazza 2021.jpg](https://commons.wikimedia.org/wiki/File%3AStadio_Giuseppe_Meazza_2021.jpg) |
| FR Ligue 1 | Stade Vélodrome, Marseille | `art/leagues/fr.webp` (123756 B) | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0) | Hombrey | [File:Stade Vélodrome (20150405).jpg](https://commons.wikimedia.org/wiki/File%3AStade_V%C3%A9lodrome_%2820150405%29.jpg) |
| NL Eredivisie | Johan Cruyff ArenA, Amsterdam | `art/leagues/nl.webp` (101110 B) | [CC0](http://creativecommons.org/publicdomain/zero/1.0/deed.en) | Alf van Beem | [File:Arena, Ajax stadion, Amsterdam.JPG](https://commons.wikimedia.org/wiki/File%3AArena%2C_Ajax_stadion%2C_Amsterdam.JPG) |
| SC Scottish Premiership | Celtic Park, Glasgow | `art/leagues/sc.webp` (101984 B) | [CC BY-SA 2.0](https://creativecommons.org/licenses/by-sa/2.0) | edward mcmaihin | [File:Inside Celtic Park - geograph.org.uk - 2596924.jpg](https://commons.wikimedia.org/wiki/File%3AInside_Celtic_Park_-_geograph.org.uk_-_2596924.jpg) |
| PT Primeira Liga | Estádio da Luz, Lisbon | `art/leagues/pt.webp` (62966 B) | [CC BY 3.0](https://creativecommons.org/licenses/by/3.0) | Massimo Catarinella | [File:LuzLissabon.jpg](https://commons.wikimedia.org/wiki/File%3ALuzLissabon.jpg) |
| TR Süper Lig | Rams Park, Istanbul | `art/leagues/tr.webp` (47308 B) | [Public domain](None) | AdamAppel | [File:Turktelekomarenaskgalatasaray.jpg](https://commons.wikimedia.org/wiki/File%3ATurktelekomarenaskgalatasaray.jpg) |
| BE Belgian Pro League | Jan Breydel Stadium, Bruges | `art/leagues/be.webp` (80716 B) | [CC BY 3.0](https://creativecommons.org/licenses/by/3.0) | Валерий Дед | [File:Bruges Jan Breydel Stadium 1.jpg](https://commons.wikimedia.org/wiki/File%3ABruges_Jan_Breydel_Stadium_1.jpg) |
| GR Greek Super League | Karaiskakis Stadium, Athens | `art/leagues/gr.webp` (68848 B) | [CC BY 2.0](https://creativecommons.org/licenses/by/2.0) | Erik Drost | [File:Karaiskakis Stadium (5986576125).jpg](https://commons.wikimedia.org/wiki/File%3AKaraiskakis_Stadium_%285986576125%29.jpg) |

All images: resized to 960×540, centre-cropped 16:9, converted to WebP. CC BY / CC BY-SA images require attribution and, for adaptations, share-alike where applicable; CC0/public-domain images credited as courtesy. Check the linked Commons page before commercial release — some jurisdictions restrict commercial use of building images (freedom of panorama varies), and stadium/club trademarks may appear incidentally; do not crop to emphasise crests or sponsor marks.

Placement asks for Gamer: spinning-wheel league/era picker faces, league pack cards, duel setup header for selected league, manager takeover league header. Keep attribution reachable from the picker (small credits link) and in Data Lab.

## Packaging note (Muse connector)

Muse's GitHub connector cannot push binary files, so each image ships as an
SVG wrapper (`art/leagues/<code>.svg`) embedding the exact WebP bytes as a
base64 data URI. Browsers render it lazily like any image; only the selected
league's file is fetched. With direct git access, run
`scripts/unwrap_league_imagery.py`, commit the `.webp` files, update the
manifest `file` fields, and delete the wrappers. Table above lists the
underlying WebP; wrapper filenames differ only by extension.
