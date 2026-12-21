#!/usr/bin/env python3
"""Download real top-four crests and write client club metadata.

Sources: English Wikipedia page images (Wikimedia file path) and Wikidata
(P571 founded, P115 ground, P159 city, P1449 nickname). Personal hobby
build for Tight Margins. Crests are saved under client/public so GitHub
Pages never hotlinks them.

Run from the repo root: python3 scripts/fetch_top4_crests.py
"""
from __future__ import annotations

import json
import re
import subprocess
import time
import unicodedata
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PLAYERS = ROOT / "client/src/data/players.json"
OUT_META = ROOT / "client/src/data/club-meta.json"
CREST_DIR = ROOT / "client/public/crests"
LEAGUE_DIR = ROOT / "client/public/leagues"
UA = "TightMarginsData/1.0 (hobby football game; github.com/MMG-code/tight-margins)"

# league, full name, wikipedia title, game-name aliases, nickname, key honours
# Aliases are the exact strings stored on player rows and the manager canon names.
CLUBS: list[tuple[str, str, str, list[str], str, str]] = [
    # Premier League
    ("PL", "Arsenal", "Arsenal F.C.", ["Arsenal"], "The Gunners", "13 league titles and 14 FA Cups"),
    ("PL", "Aston Villa", "Aston Villa F.C.", ["Aston Villa"], "The Villans", "European Cup winners, 1982"),
    ("PL", "Barnsley", "Barnsley F.C.", ["Barnsley"], "The Tykes", "Premier League, 1997/98"),
    ("PL", "Birmingham City", "Birmingham City F.C.", ["Birmingham City", "Birmingham"], "The Blues", "League Cup winners, 2011"),
    ("PL", "Blackburn Rovers", "Blackburn Rovers F.C.", ["Blackburn Rovers", "Blackburn"], "The Rovers", "Premier League champions, 1994/95"),
    ("PL", "Blackpool", "Blackpool F.C.", ["Blackpool"], "The Tangerines", "FA Cup winners, 1953"),
    ("PL", "Bolton Wanderers", "Bolton Wanderers F.C.", ["Bolton Wanderers", "Bolton"], "The Trotters", "FA Cup winners, four times"),
    ("PL", "AFC Bournemouth", "AFC Bournemouth", ["AFC Bournemouth", "Bournemouth"], "The Cherries", "Promoted to the Premier League, 2015"),
    ("PL", "Bradford City", "Bradford City A.F.C.", ["Bradford City", "Bradford"], "The Bantams", "Premier League, 1999–2001"),
    ("PL", "Brentford", "Brentford F.C.", ["Brentford"], "The Bees", "Premier League since 2021"),
    ("PL", "Brighton & Hove Albion", "Brighton & Hove Albion F.C.", ["Brighton"], "The Seagulls", "FA Cup runners-up, 1983"),
    ("PL", "Burnley", "Burnley F.C.", ["Burnley"], "The Clarets", "League champions, 1960"),
    ("PL", "Cardiff City", "Cardiff City F.C.", ["Cardiff City", "Cardiff"], "The Bluebirds", "FA Cup winners, 1927"),
    ("PL", "Charlton Athletic", "Charlton Athletic F.C.", ["Charlton Athletic", "Charlton"], "The Addicks", "FA Cup winners, 1947"),
    ("PL", "Chelsea", "Chelsea F.C.", ["Chelsea"], "The Blues", "European Cup and Club World Cup winners"),
    ("PL", "Coventry City", "Coventry City F.C.", ["Coventry City", "Coventry"], "The Sky Blues", "FA Cup winners, 1987"),
    ("PL", "Crystal Palace", "Crystal Palace F.C.", ["Crystal Palace"], "The Eagles", "FA Cup winners"),
    ("PL", "Derby County", "Derby County F.C.", ["Derby County", "Derby"], "The Rams", "League champions, 1972 and 1975"),
    ("PL", "Everton", "Everton F.C.", ["Everton"], "The Toffees", "Nine league titles"),
    ("PL", "Fulham", "Fulham F.C.", ["Fulham"], "The Cottagers", "Europa League finalists, 2010"),
    ("PL", "Huddersfield Town", "Huddersfield Town A.F.C.", ["Huddersfield Town", "Huddersfield"], "The Terriers", "Three straight league titles, 1924–26"),
    ("PL", "Hull City", "Hull City A.F.C.", ["Hull City", "Hull"], "The Tigers", "FA Cup runners-up, 2014"),
    ("PL", "Ipswich Town", "Ipswich Town F.C.", ["Ipswich Town", "Ipswich"], "The Tractor Boys", "UEFA Cup winners, 1981"),
    ("PL", "Leeds United", "Leeds United F.C.", ["Leeds"], "The Whites", "League champions, 1992"),
    ("PL", "Leicester City", "Leicester City F.C.", ["Leicester City", "Leicester"], "The Foxes", "Premier League champions, 2015/16"),
    ("PL", "Liverpool", "Liverpool F.C.", ["Liverpool"], "The Reds", "Six European Cups"),
    ("PL", "Luton Town", "Luton Town F.C.", ["Luton Town", "Luton"], "The Hatters", "League Cup winners, 1988"),
    ("PL", "Manchester City", "Manchester City F.C.", ["Man City", "Manchester City"], "The Citizens", "Premier League and Champions League winners"),
    ("PL", "Manchester United", "Manchester United F.C.", ["Man Utd", "Manchester United", "Manchester Utd"], "The Red Devils", "20 league titles and three European Cups"),
    ("PL", "Middlesbrough", "Middlesbrough F.C.", ["Middlesbrough"], "The Boro", "League Cup winners, 2004"),
    ("PL", "Newcastle United", "Newcastle United F.C.", ["Newcastle"], "The Magpies", "Four league titles"),
    ("PL", "Norwich City", "Norwich City F.C.", ["Norwich City", "Norwich"], "The Canaries", "League Cup winners, 1962 and 1985"),
    ("PL", "Nottingham Forest", "Nottingham Forest F.C.", ["Nottingham Forest", "Nottm Forest"], "The Garibaldi", "Back-to-back European Cups, 1979 and 1980"),
    ("PL", "Oldham Athletic", "Oldham Athletic A.F.C.", ["Oldham Athletic", "Oldham"], "The Latics", "Premier League founding members, 1992"),
    ("PL", "Portsmouth", "Portsmouth F.C.", ["Portsmouth"], "Pompey", "FA Cup winners, 2008"),
    ("PL", "Queens Park Rangers", "Queens Park Rangers F.C.", ["Queens Park Rangers", "QPR"], "The Hoops", "League Cup winners, 1967"),
    ("PL", "Reading", "Reading F.C.", ["Reading"], "The Royals", "Championship champions, 2006 and 2012"),
    ("PL", "Sheffield United", "Sheffield United F.C.", ["Sheffield United", "Sheff Utd"], "The Blades", "League champions, 1898"),
    ("PL", "Sheffield Wednesday", "Sheffield Wednesday F.C.", ["Sheffield Wednesday", "Sheff Wed"], "The Owls", "League Cup winners, four times"),
    ("PL", "Southampton", "Southampton F.C.", ["Southampton"], "The Saints", "FA Cup winners, 1976"),
    ("PL", "Tottenham Hotspur", "Tottenham Hotspur F.C.", ["Spurs", "Tottenham"], "The Lilywhites", "League and European Cup Winners' Cup"),
    ("PL", "Stoke City", "Stoke City F.C.", ["Stoke City", "Stoke"], "The Potters", "League Cup winners, 1972"),
    ("PL", "Sunderland", "Sunderland A.F.C.", ["Sunderland"], "The Black Cats", "Six league titles"),
    ("PL", "Swansea City", "Swansea City A.F.C.", ["Swansea City", "Swansea"], "The Swans", "League Cup winners, 2013"),
    ("PL", "Swindon Town", "Swindon Town F.C.", ["Swindon Town", "Swindon"], "The Robins", "League Cup winners, 1969"),
    ("PL", "Watford", "Watford F.C.", ["Watford"], "The Hornets", "FA Cup runners-up, 1984 and 2019"),
    ("PL", "West Bromwich Albion", "West Bromwich Albion F.C.", ["West Bromwich Albion", "West Brom"], "The Baggies", "FA Cup winners, five times"),
    ("PL", "West Ham United", "West Ham United F.C.", ["West Ham"], "The Hammers", "Cup Winners' Cup 1965, Conference League 2023"),
    ("PL", "Wigan Athletic", "Wigan Athletic F.C.", ["Wigan Athletic", "Wigan"], "The Latics", "FA Cup winners, 2013"),
    ("PL", "Wimbledon", "Wimbledon F.C.", ["Wimbledon"], "The Dons", "FA Cup winners, 1988"),
    ("PL", "Wolverhampton Wanderers", "Wolverhampton Wanderers F.C.", ["Wolves", "Wolverhampton"], "The Wolves", "Three league titles in the 1950s"),
    # La Liga
    ("ES", "Rayo Vallecano", "Rayo Vallecano", ["Rayo Vallecano", "AD Rayo Vallecano"], "Los Franjirrojos", "UEFA Cup quarter-finalists, 2001"),
    ("ES", "Albacete", "Albacete Balompié", ["Albacete Balompié"], "El Alba", "La Liga, 1991–96"),
    ("ES", "Athletic Bilbao", "Athletic Bilbao", ["Athletic Bilbao", "Athletic Club"], "Los Leones", "Eight La Liga titles"),
    ("ES", "Atlético Madrid", "Atlético Madrid", ["Atlético Madrid", "Atletico Madrid"], "Los Colchoneros", "La Liga and Europa League winners"),
    ("ES", "Barcelona", "FC Barcelona", ["Barcelona"], "Barça", "Five European Cups"),
    ("ES", "Cádiz", "Cádiz CF", ["Cádiz"], "El Submarino Amarillo", "La Liga regulars of the 1980s and 2020s"),
    ("ES", "Leganés", "CD Leganés", ["CD Leganés"], "Los Pepineros", "La Liga, 2016–20 and 2024"),
    ("ES", "Logroñés", "CD Logroñés", ["CD Logroñés"], "Logroñés", "La Liga, 1987–97"),
    ("ES", "Numancia", "CD Numancia", ["CD Numancia"], "Los Rojillos", "La Liga, 1999 and 2008"),
    ("ES", "Tenerife", "CD Tenerife", ["CD Tenerife"], "Los Chicharreros", "UEFA Cup semi-finalists, 1997"),
    ("ES", "Celta Vigo", "RC Celta de Vigo", ["Celta de Vigo", "Celta"], "Os Celestes", "Intertoto and UEFA Cup semi-finalists"),
    ("ES", "Extremadura", "CF Extremadura", ["CF Extremadura"], "Azulgranas", "La Liga, 1996–99"),
    ("ES", "Córdoba", "Córdoba CF", ["Córdoba"], "Los Califas", "La Liga, 2014/15"),
    ("ES", "Mérida", "CP Mérida", ["CP Mérida"], "Los Romanos", "La Liga, 1995–98"),
    ("ES", "Deportivo La Coruña", "Deportivo de La Coruña", ["Deportivo"], "Depor", "La Liga champions, 2000"),
    ("ES", "Alavés", "Deportivo Alavés", ["Deportivo Alavés", "Alavés", "Alaves"], "El Glorioso", "UEFA Cup runners-up, 2001"),
    ("ES", "Elche", "Elche CF", ["Elche"], "Los Franjiverdes", "Copa del Rey semi-finalists"),
    ("ES", "Espanyol", "RCD Espanyol", ["Espanyol", "RCD Español"], "Los Periquitos", "Copa del Rey winners, four times"),
    ("ES", "Getafe", "Getafe CF", ["Getafe"], "Los Azulones", "Copa del Rey runners-up, 2007 and 2008"),
    ("ES", "Gimnàstic", "Gimnàstic de Tarragona", ["Gimnàstic de Tarragona"], "Nàstic", "La Liga, 2006/07"),
    ("ES", "Girona", "Girona FC", ["Girona"], "Blanquivermells", "La Liga third place, 2023/24"),
    ("ES", "Granada", "Granada CF", ["Granada"], "El Graná", "Copa del Rey runners-up, 1959"),
    ("ES", "Hércules", "Hércules CF", ["Hércules"], "Los Herculanos", "La Liga, 1996 and 2010"),
    ("ES", "Levante", "Levante UD", ["Levante"], "Los Granotas", "Copa del Rey semi-finalists"),
    ("ES", "Málaga", "Málaga CF", ["Málaga"], "Los Boquerones", "Champions League quarter-finalists, 2013"),
    ("ES", "Mallorca", "RCD Mallorca", ["Mallorca"], "Los Bermellones", "Copa del Rey winners, 2003"),
    ("ES", "Osasuna", "CA Osasuna", ["Osasuna"], "Los Rojillos", "Copa del Rey runners-up, 2005 and 2023"),
    ("ES", "Racing Santander", "Racing de Santander", ["Racing Santander"], "Los Racinguistas", "La Liga runners-up, 1931"),
    ("ES", "Real Betis", "Real Betis", ["Real Betis"], "Los Verdiblancos", "La Liga champions, 1935"),
    ("ES", "Real Madrid", "Real Madrid CF", ["Real Madrid"], "Los Blancos", "The most European Cups"),
    ("ES", "Real Murcia", "Real Murcia CF", ["Real Murcia"], "Los Pimentoneros", "La Liga, nine seasons in the modern era"),
    ("ES", "Real Oviedo", "Real Oviedo", ["Real Oviedo"], "Los Carbayones", "La Liga through the 1990s"),
    ("ES", "Real Sociedad", "Real Sociedad", ["Real Sociedad"], "La Real", "Back-to-back La Liga titles, 1981 and 1982"),
    ("ES", "Real Valladolid", "Real Valladolid", ["Real Valladolid", "Real Valladolid Deportivo"], "Pucela", "Copa de la Liga winners, 1984"),
    ("ES", "Recreativo", "Recreativo de Huelva", ["Recreativo Huelva"], "El Decano", "Oldest club in Spain, founded 1889"),
    ("ES", "Compostela", "SD Compostela", ["SD Compostela"], "Esedé", "La Liga, 1994–98"),
    ("ES", "Eibar", "SD Eibar", ["SD Eibar"], "Los Armeros", "Seven straight La Liga seasons"),
    ("ES", "Huesca", "SD Huesca", ["SD Huesca"], "Los Oscenses", "La Liga, 2018 and 2020"),
    ("ES", "Sevilla", "Sevilla FC", ["Sevilla"], "Los Nervionenses", "Seven Europa League titles"),
    ("ES", "Sporting Gijón", "Sporting de Gijón", ["Sporting Gijón"], "Los Rojiblancos", "La Liga mainstays of the 1990s"),
    ("ES", "Almería", "UD Almería", ["UD Almería"], "Los Rojiblancos", "La Liga, 2007–14 and 2022"),
    ("ES", "Las Palmas", "UD Las Palmas", ["UD Las Palmas"], "La Unión Deportiva", "La Liga runners-up, 1969"),
    ("ES", "Salamanca", "UD Salamanca", ["UD Salamanca"], "Los Charros", "La Liga, 1995–99"),
    ("ES", "Lleida", "UE Lleida", ["UE Lleida"], "Els Blaus", "La Liga, 1993/94"),
    ("ES", "Valencia", "Valencia CF", ["Valencia"], "Los Ches", "La Liga and UEFA Cup winners"),
    ("ES", "Villarreal", "Villarreal CF", ["Villarreal"], "The Yellow Submarine", "Europa League winners, 2021"),
    ("ES", "Xerez", "Xerez CD", ["Xerez"], "Los Azulinos", "La Liga, 2009/10"),
    ("ES", "Real Zaragoza", "Real Zaragoza", ["Zaragoza"], "Los Maños", "Cup Winners' Cup, 1995"),
    # Bundesliga
    ("DE", "Heidenheim", "1. FC Heidenheim", ["1.FC Heidenheim 1846", "1. Fußballclub Heidenheim 1846"], "Die Rot-Blauen", "Bundesliga debut, 2023"),
    ("DE", "Kaiserslautern", "1. FC Kaiserslautern", ["1.FC Kaiserslautern"], "Die Roten Teufel", "Bundesliga champions, 1998"),
    ("DE", "Köln", "1. FC Köln", ["1.FC Köln", "Köln", "Koln"], "The Billy Goats", "Bundesliga champions, 1964 and 1978"),
    ("DE", "Nürnberg", "1. FC Nürnberg", ["1.FC Nuremberg", "Nürnberg", "Nuremberg"], "Der Club", "Nine German titles"),
    ("DE", "Saarbrücken", "1. FC Saarbrücken", ["1.FC Saarbrücken"], "Die Molschder", "Bundesliga, 1992/93"),
    ("DE", "Union Berlin", "1. FC Union Berlin", ["1.FC Union Berlin", "Union Berlin"], "Die Eisernen", "Bundesliga and European nights since 2019"),
    ("DE", "Alemannia Aachen", "Alemannia Aachen", ["Alemannia Aachen"], "Die Kartoffelkäfer", "UEFA Cup, 2004/05"),
    ("DE", "Arminia Bielefeld", "Arminia Bielefeld", ["Arminia Bielefeld"], "Die Arminen", "Bundesliga across four spells"),
    ("DE", "Uerdingen", "KFC Uerdingen 05", ["Bayer 05 Uerdingen", "KFC Uerdingen 05"], "Die Krefelder", "DFB-Pokal winners, 1985"),
    ("DE", "Bayern Munich", "FC Bayern Munich", ["Bayern Munich", "Bayern"], "The Bavarians", "Record Bundesliga and six European Cups"),
    ("DE", "Borussia Dortmund", "Borussia Dortmund", ["Dortmund"], "BVB", "Champions League winners, 1997"),
    ("DE", "Eintracht Braunschweig", "Eintracht Braunschweig", ["Eintracht Braunschweig"], "Die Löwen", "Bundesliga champions, 1967"),
    ("DE", "Augsburg", "FC Augsburg", ["FC Augsburg", "Augsburg"], "Die Fuggerstädter", "Bundesliga since 2011"),
    ("DE", "Energie Cottbus", "FC Energie Cottbus", ["FC Energie Cottbus"], "Die Lausitzer", "UEFA Cup, 2007"),
    ("DE", "Hansa Rostock", "FC Hansa Rostock", ["FC Hansa Rostock"], "Die Kogge", "The last DDR champion, 1991"),
    ("DE", "Ingolstadt", "FC Ingolstadt 04", ["FC Ingolstadt 04"], "Die Schanzer", "Bundesliga, 2015–17"),
    ("DE", "St. Pauli", "FC St. Pauli", ["FC St. Pauli", "St. Pauli"], "The Buccaneers", "Kult club of the Millerntor"),
    ("DE", "Fortuna Düsseldorf", "Fortuna Düsseldorf", ["Fortuna Düsseldorf"], "F95", "DFB-Pokal winners, 1979 and 1980"),
    ("DE", "Eintracht Frankfurt", "Eintracht Frankfurt", ["Frankfurt"], "Die Adler", "UEFA Cup and Europa League winners"),
    ("DE", "Freiburg", "SC Freiburg", ["Freiburg"], "Breisgau", "Regular European football since the 1990s"),
    ("DE", "Borussia Mönchengladbach", "Borussia Mönchengladbach", ["Gladbach", "Mönchengladbach"], "The Foals", "Five Bundesliga titles in the 1970s"),
    ("DE", "Hamburger SV", "Hamburger SV", ["Hamburg"], "Rothosen", "European Cup winners, 1983"),
    ("DE", "Hannover 96", "Hannover 96", ["Hannover 96"], "Die Roten", "German champions, 1938 and 1954"),
    ("DE", "Hertha BSC", "Hertha BSC", ["Hertha Berlin", "Hertha"], "Die Alte Dame", "Bundesliga mainstays of the 2000s"),
    ("DE", "Hoffenheim", "TSG 1899 Hoffenheim", ["Hoffenheim"], "Die Kraichgauer", "Bundesliga since 2008"),
    ("DE", "Holstein Kiel", "Holstein Kiel", ["Holstein Kiel"], "Die Störche", "Bundesliga debut, 2024"),
    ("DE", "Karlsruher SC", "Karlsruher SC", ["Karlsruher SC"], "KSC", "UEFA Cup semi-finalists, 1994"),
    ("DE", "RB Leipzig", "RB Leipzig", ["Leipzig"], "Die Roten Bullen", "DFB-Pokal winners, 2022 and 2023"),
    ("DE", "Bayer Leverkusen", "Bayer 04 Leverkusen", ["Leverkusen"], "Werkself", "Unbeaten Bundesliga and cup double, 2024"),
    ("DE", "Mainz 05", "1. FSV Mainz 05", ["Mainz"], "Die Nullfünfer", "Bundesliga regulars since 2009"),
    ("DE", "MSV Duisburg", "MSV Duisburg", ["MSV Duisburg"], "Die Zebras", "DFB-Pokal runners-up, four times"),
    ("DE", "Paderborn", "SC Paderborn 07", ["SC Paderborn 07", "Paderborn"], "SCP", "Bundesliga, 2014 and 2019"),
    ("DE", "Schalke 04", "FC Schalke 04", ["Schalke"], "The Royal Blues", "Seven German titles"),
    ("DE", "Dynamo Dresden", "Dynamo Dresden", ["SG Dynamo Dresden"], "Die SGD", "Eight DDR titles"),
    ("DE", "Wattenscheid", "SG Wattenscheid 09", ["SG Wattenscheid 09"], "09", "Bundesliga, 1990–94"),
    ("DE", "Greuther Fürth", "SpVgg Greuther Fürth", ["SpVgg Greuther Fürth"], "Das Kleeblatt", "Three German titles before the Bundesliga"),
    ("DE", "Unterhaching", "SpVgg Unterhaching", ["SpVgg Unterhaching"], "Haching", "Bundesliga, 1999–2001"),
    ("DE", "SSV Ulm", "SSV Ulm 1846", ["SSV Ulm 1846"], "Die Spatzen", "Bundesliga, 1999/2000"),
    ("DE", "VfB Stuttgart", "VfB Stuttgart", ["Stuttgart"], "Die Schwaben", "Five German titles"),
    ("DE", "Darmstadt 98", "SV Darmstadt 98", ["SV Darmstadt 98", "Darmstadt"], "Die Lilien", "Bundesliga, 2015–17 and 2023"),
    ("DE", "1860 Munich", "TSV 1860 Munich", ["TSV 1860 Munich"], "Die Löwen", "Bundesliga champions, 1966"),
    ("DE", "VfB Leipzig", "1. FC Lokomotive Leipzig", ["VfB Leipzig"], "Lok", "Bundesliga, 1993/94"),
    ("DE", "Bochum", "VfL Bochum", ["VfL Bochum", "Bochum"], "Die Unabsteigbaren", "Decades in the Bundesliga"),
    ("DE", "Werder Bremen", "SV Werder Bremen", ["Werder Bremen", "Bremen"], "Die Werderaner", "Bundesliga and Cup Winners' Cup"),
    ("DE", "Wolfsburg", "VfL Wolfsburg", ["Wolfsburg"], "Die Wölfe", "Bundesliga champions, 2009"),
    # Serie A
    ("IT", "Cesena", "AC Cesena", ["AC Cesena"], "I Cavallucci", "Serie A across several spells"),
    ("IT", "Fiorentina", "ACF Fiorentina", ["Fiorentina", "AC Fiorentina"], "La Viola", "Two Serie A titles and a Cup Winners' Cup"),
    ("IT", "Monza", "AC Monza", ["AC Monza", "Monza"], "I Biancorossi", "Serie A return, 2022"),
    ("IT", "Parma", "Parma Calcio 1913", ["Parma", "AC Parma", "Parma Calcio 1913"], "I Crociati", "UEFA Cup and Cup Winners' Cup"),
    ("IT", "Perugia", "AC Perugia", ["AC Perugia"], "I Grifoni", "UEFA Cup semi-finalists, 1979"),
    ("IT", "Reggiana", "AC Reggiana 1919", ["AC Reggiana"], "I Granata", "Serie A, 1993–97"),
    ("IT", "Siena", "AC Siena", ["AC Siena"], "I Bianconeri", "Serie A, 2003–13"),
    ("IT", "Venezia", "Venezia FC", ["Venezia", "AC Venezia 1907"], "I Leoni Alati", "Serie A returns in 1998 and 2021"),
    ("IT", "Ancona", "US Ancona", ["Ancona Calcio"], "I Dorici", "Serie A, 1992 and 2003"),
    ("IT", "Bari", "SSC Bari", ["AS Bari", "Bari"], "I Galletti", "Serie A regulars of the 1990s"),
    ("IT", "Livorno", "US Livorno 1915", ["AS Livorno"], "Gli Amaranto", "Serie A, 2004–14"),
    ("IT", "Ascoli", "Ascoli Calcio 1898 FC", ["Ascoli Calcio 1898"], "I Bianconeri", "Serie A, 2005–07"),
    ("IT", "Roma", "AS Roma", ["Roma", "Associazione Sportiva Roma"], "I Giallorossi", "Three Serie A titles"),
    ("IT", "Atalanta", "Atalanta BC", ["Atalanta"], "La Dea", "Europa League winners, 2024"),
    ("IT", "Benevento", "Benevento Calcio", ["Benevento Calcio"], "Le Streghe", "Serie A, 2017 and 2020"),
    ("IT", "Bologna", "Bologna FC 1909", ["Bologna FC 1909", "Bologna Football Club 1909", "Bologna"], "I Rossoblù", "Seven Serie A titles"),
    ("IT", "Brescia", "Brescia Calcio", ["Brescia Calcio", "Brescia Calcio (- 2025)", "Brescia"], "Le Rondinelle", "Serie A across three centuries"),
    ("IT", "Cagliari", "Cagliari Calcio", ["Cagliari Calcio", "Cagliari"], "Gli Isolani", "Serie A champions, 1970"),
    ("IT", "Catania", "Calcio Catania", ["Calcio Catania"], "Gli Elefanti", "Serie A, 2006–14"),
    ("IT", "Padova", "Calcio Padova", ["Calcio Padova"], "I Biancoscudati", "Serie A, 1994–96"),
    ("IT", "Carpi", "Carpi FC 1909", ["Carpi FC 1909"], "I Biancorossi", "Serie A, 2015/16"),
    ("IT", "Chievo", "ChievoVerona", ["Chievo Verona", "Chievo"], "The Flying Donkeys", "A decade in Serie A"),
    ("IT", "Como", "Como 1907", ["Como 1907", "Como Calcio", "Como"], "I Lariani", "Serie A returns in 2002 and 2024"),
    ("IT", "Pescara", "Delfino Pescara 1936", ["Delfino Pescara 1936", "Pescara Calcio", "Pescara"], "I Delfini", "Serie A, 1992, 2012 and 2016"),
    ("IT", "Crotone", "FC Crotone", ["FC Crotone"], "I Pitagorici", "Serie A, 2016–21"),
    ("IT", "Empoli", "Empoli FC", ["FC Empoli", "Empoli"], "Gli Azzurri", "Regular Serie A side since the late 1990s"),
    ("IT", "Messina", "ACR Messina", ["FC Messina Peloro"], "I Giallorossi", "Serie A, 2004–07"),
    ("IT", "Foggia", "Calcio Foggia 1920", ["Foggia Calcio"], "I Satanelli", "Zeman's Serie A side of the early 1990s"),
    ("IT", "Frosinone", "Frosinone Calcio", ["Frosinone Calcio"], "I Ciociari", "Serie A, 2015, 2018 and 2023"),
    ("IT", "Genoa", "Genoa CFC", ["Genoa CFC", "Genoa 1893", "Genoa"], "Il Grifone", "Nine Italian titles"),
    ("IT", "Hellas Verona", "Hellas Verona FC", ["Hellas Verona", "Verona"], "I Mastini", "Serie A champions, 1985"),
    ("IT", "Inter", "Inter Milan", ["Inter", "Internazionale", "Inter Milan"], "Nerazzurri", "Three European Cups"),
    ("IT", "Juventus", "Juventus FC", ["Juventus"], "The Old Lady", "Italy's record league champions, two European Cups"),
    ("IT", "Lazio", "SS Lazio", ["Lazio", "Società Sportiva Lazio S.p.A."], "Biancocelesti", "Serie A and Cup Winners' Cup"),
    ("IT", "Milan", "AC Milan", ["Milan"], "Rossoneri", "Seven European Cups"),
    ("IT", "Modena", "Modena FC", ["Modena"], "I Canarini", "Serie A, 2002–04"),
    ("IT", "Napoli", "SSC Napoli", ["Napoli"], "Partenopei", "Serie A champions"),
    ("IT", "Novara", "Novara FC", ["Novara Calcio 1908"], "Gli Azzurri", "Serie A, 2011/12"),
    ("IT", "Piacenza", "Piacenza Calcio 1919", ["Piacenza"], "I Biancorossi", "Serie A, 1993–2003"),
    ("IT", "Pisa", "Pisa SC", ["Pisa Sporting Club", "Pisa"], "I Nerazzurri", "Mitropa Cup winners, 1988"),
    ("IT", "Reggina", "Reggina 1914", ["Reggina Calcio"], "Gli Amaranto", "Serie A, 1999–2009"),
    ("IT", "SPAL", "SPAL", ["SPAL", "SPAL 2013"], "I Biancazzurri", "Serie A, 2017–20"),
    ("IT", "Spezia", "Spezia Calcio", ["Spezia Calcio", "Spezia"], "Gli Aquilotti", "Serie A, 2020–23"),
    ("IT", "Torino", "Torino FC", ["Torino", "Torino Calcio"], "Il Toro", "Seven Italian titles"),
    ("IT", "Treviso", "Treviso FBC 1993", ["Treviso FBC 1993"], "I Biancocelesti", "Serie A, 2005/06"),
    ("IT", "Sampdoria", "UC Sampdoria", ["UC Sampdoria", "Sampdoria"], "I Blucerchiati", "Serie A and Cup Winners' Cup, 1990 and 1991"),
    ("IT", "Udinese", "Udinese Calcio", ["Udinese Calcio", "Udinese"], "Le Zebrette", "Champions League regulars of the 2000s"),
    ("IT", "Cremonese", "US Cremonese", ["US Cremonese", "Cremonese"], "I Grigiorossi", "Serie A returns in 1993 and 2022"),
    ("IT", "Lecce", "US Lecce", ["US Lecce", "Lecce"], "I Salentini", "Serie A regulars from the south"),
    ("IT", "Palermo", "Palermo FC", ["US Palermo", "Palermo"], "I Rosanero", "UEFA Cup semi-finalists, 2006"),
    ("IT", "Salernitana", "US Salernitana 1919", ["US Salernitana", "US Salernitana 1919", "Salernitana"], "I Granata", "Serie A, 1998 and 2021–24"),
    ("IT", "Sassuolo", "US Sassuolo Calcio", ["US Sassuolo", "Sassuolo"], "I Neroverdi", "A decade in Serie A"),
    ("IT", "Vicenza", "LR Vicenza", ["Vicenza Calcio", "Vicenza"], "I Biancorossi", "Coppa Italia winners, 1997"),
]

LEAGUES = {
    "PL": ("Premier League", "Premier_League_Logo.svg"),
    "ES": ("La Liga", "LaLiga EA Sports 2023 Vertical Logo.svg"),
    "DE": ("Bundesliga", "Bundesliga_logo_(2017).svg"),
    "IT": ("Serie A", "Serie_A_ENILIVE_logo.svg"),
}

# Rows tagged PL/ES/DE/IT that are not clubs from those four leagues.
# They keep the generated badge. Real top-four clubs under any spelling are aliased above.
NOISE = {
    "Beşiktaş Jimnastik Kulübü", "Celtic", "Dijon FCO", "FC Girondins Bordeaux", "FC Lorient",
    "Gil Vicente", "KAA Gent", "Lille", "Lyon", "Marseille", "Monaco", "PSV Eindhoven",
    "SL Benfica", "Stade Rennais", "Trabzonspor", "Yeni Malatyaspor",
}

LOGO_HINT = re.compile(r"logo|crest|badge|escudo|wappen|stemma|emblem|blason|shield|coat", re.I)
PHOTO_HINT = re.compile(r"stadium|squad|team|player|match|photo|portrait|flag of|pog\.|commons-logo|soccer ball|map|icon |kit\b|shirt|jersey|celebration|trophy", re.I)


def norm(s: str) -> str:
    s = unicodedata.normalize("NFKD", s)
    s = "".join(c for c in s if not unicodedata.combining(c))
    s = s.lower().replace("&", " and ").replace("'", "")
    s = re.sub(r"[^a-z0-9]+", " ", s)
    return re.sub(r"\s+", " ", s).strip()


def slugify(s: str) -> str:
    n = norm(s)
    return n.replace(" ", "-")[:64] or "club"


def fetch(url: str, timeout: int = 40) -> bytes:
    import urllib.error
    for attempt in range(6):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "*/*"})
            with urllib.request.urlopen(req, timeout=timeout) as res:
                return res.read()
        except urllib.error.HTTPError as exc:
            if exc.code == 429 and attempt < 5:
                time.sleep(1.5 * (attempt + 1))
                continue
            raise
        except Exception:
            if attempt == 5:
                raise
            time.sleep(0.8 * (attempt + 1))
    raise RuntimeError(f"fetch failed {url}")


def fetch_json(url: str) -> dict:
    return json.loads(fetch(url).decode("utf-8"))


def clean_wiki_value(val: str) -> str:
    val = re.sub(r"<!--.*?-->", "", val, flags=re.S)
    val = re.sub(r"<ref[^>]*>.*?</ref>", "", val, flags=re.S | re.I)
    val = re.sub(r"<ref[^>]*/>", "", val, flags=re.I)
    val = re.sub(r"\{\{[^{}]*\}\}", "", val)
    val = re.sub(r"\[\[(?:[^\]|]+\|)?([^\]]+)\]\]", r"\1", val)
    val = val.split("<br")[0].split("{{!")[0]
    val = re.sub(r"<[^>]+>", "", val)
    return re.sub(r"\s+", " ", val).strip(" .")


def extract_field(wikitext: str, keys: tuple[str, ...]) -> str:
    head = re.sub(r"<!--.*?-->", "", wikitext.split("\n==", 1)[0], flags=re.S)
    for key in keys:
        m = re.search(rf"^\|\s*{key}\s*=\s*(.+)$", head, re.M | re.I)
        if not m:
            continue
        val = clean_wiki_value(m.group(1))
        if val and not val.startswith("{{"):
            return val
    return ""


def extract_image(wikitext: str) -> str:
    """Infobox crest. Football pages put it in `| image =`, even when page_image is unset."""
    head = wikitext.split("\n==", 1)[0]
    head = re.sub(r"<!--.*?-->", "", head, flags=re.S)
    for key in ("image", "logo", "crest"):
        m = re.search(rf"^\|\s*{key}\s*=\s*(.+)$", head, re.M | re.I)
        if not m:
            continue
        val = m.group(1).strip()
        val = re.sub(r"^\[\[(?:File|Image):", "", val, flags=re.I)
        val = re.split(r"\||\{\{!\}\}", val)[0].split("]")[0].strip().strip("'\"")
        val = re.sub(r"^File:", "", val, flags=re.I).strip()
        if val and not val.startswith("{{") and "." in val and not PHOTO_HINT.search(val):
            return val
    return ""


def wiki_batch(titles: list[str]) -> dict[str, dict]:
    """Map requested title -> {title, qid, image} from the infobox lead."""
    out: dict[str, dict] = {}
    for i in range(0, len(titles), 12):
        chunk = titles[i:i + 12]
        q = urllib.parse.urlencode({
            "action": "query",
            "prop": "revisions|pageprops",
            "rvprop": "content",
            "rvslots": "main",
            "rvsection": "0",
            "ppprop": "wikibase_item|page_image",
            "titles": "|".join(chunk),
            "redirects": "1",
            "format": "json",
            "formatversion": "2",
        })
        data = fetch_json("https://en.wikipedia.org/w/api.php?" + q)
        query = data.get("query", {})
        norm_map = {n["from"]: n["to"] for n in query.get("normalized", [])}
        redir = {r["from"]: r["to"] for r in query.get("redirects", [])}
        by_title = {p.get("title"): p for p in query.get("pages", [])}

        def resolve(title: str) -> str:
            t = norm_map.get(title, title)
            return redir.get(t, t)

        for title in chunk:
            page = by_title.get(resolve(title)) or {}
            if page.get("missing"):
                page = {}
            props = page.get("pageprops") or {}
            wikitext = ""
            revs = page.get("revisions") or []
            if revs:
                wikitext = ((revs[0].get("slots") or {}).get("main") or {}).get("content") or ""
            image = extract_image(wikitext) or (props.get("page_image") or "")
            out[title] = {
                "title": page.get("title") or title,
                "qid": props.get("wikibase_item") or "",
                "image": image,
                "ground": extract_field(wikitext, ("ground", "stadium", "home")),
                "missing": not page,
            }
        time.sleep(0.12)
    return out


def search_title(name: str) -> str | None:
    q = urllib.parse.urlencode({
        "action": "query", "list": "search", "srsearch": f"{name} football club",
        "srlimit": "1", "format": "json",
    })
    data = fetch_json("https://en.wikipedia.org/w/api.php?" + q)
    hits = data.get("query", {}).get("search", [])
    return hits[0]["title"] if hits else None


def score_file(name: str, page_image: str) -> int:
    if not name:
        return -999
    s = 0
    low = name.lower()
    if low.endswith(".svg"):
        s += 80
    elif low.endswith(".png") or low.endswith(".webp") or low.endswith(".gif"):
        s += 25
    else:
        s -= 40  # jpeg and other photos
    if LOGO_HINT.search(name):
        s += 50
    if PHOTO_HINT.search(name):
        s -= 70
    if name == page_image:
        s += 18
    if "placeholder" in low or low.startswith("flag "):
        s -= 100
    return s


def pick_file(info: dict) -> str:
    cands = []
    if info.get("page_image"):
        cands.append(info["page_image"])
    cands.extend(info.get("images") or [])
    best, best_s = "", -999
    seen = set()
    for name in cands:
        if not name or name in seen:
            continue
        seen.add(name)
        sc = score_file(name, info.get("page_image") or "")
        if sc > best_s:
            best, best_s = name, sc
    return best if best_s >= 10 else ""


def sniff(path: Path) -> str:
    raw = path.read_bytes()[:400]
    if raw.lstrip().lower().startswith(b"<html") or raw.lstrip().lower().startswith(b"<!doc"):
        return "html"
    kind = subprocess.check_output(["file", "-b", str(path)], text=True)
    if "SVG" in kind or raw.lstrip().startswith(b"<?xml") or raw.lstrip().startswith(b"<svg"):
        return "svg"
    if "PNG" in kind:
        return "png"
    if "JPEG" in kind:
        return "jpeg"
    if "GIF" in kind:
        return "gif"
    if "Web/P" in kind or "RIFF" in kind and b"WEBP" in raw:
        return "webp"
    return "bad"


def save_webp(im, dest: Path) -> Path | None:
    from PIL import Image
    if im.mode != "RGBA":
        im = im.convert("RGBA")
    if min(im.size) < 48:
        return None
    im.thumbnail((256, 256), Image.Resampling.LANCZOS)
    im.save(dest, "WEBP", quality=82, method=6)
    if dest.stat().st_size < 200:
        dest.unlink(missing_ok=True)
        return None
    return dest


def image_urls(filename: str) -> tuple[str, str, int, str]:
    """Original url, 256px thumb url, byte size, mime. Thumb keeps huge SVGs out of the repo."""
    q = urllib.parse.urlencode({
        "action": "query",
        "titles": f"File:{filename}",
        "prop": "imageinfo",
        "iiprop": "url|size|mime",
        "iiurlwidth": "256",
        "format": "json",
        "formatversion": "2",
    })
    data = fetch_json("https://en.wikipedia.org/w/api.php?" + q)
    pages = data.get("query", {}).get("pages") or []
    info = (pages[0].get("imageinfo") or [{}])[0] if pages else {}
    return info.get("url") or "", info.get("thumburl") or "", int(info.get("size") or 0), info.get("mime") or ""


def download_file(filename: str, dest_stem: Path) -> Path | None:
    original, thumb, size, mime = image_urls(filename)
    # Small vectors stay vectors. Everything else is the 256px render, which is what the UI needs.
    use_svg = mime == "image/svg+xml" and 0 < size <= 100_000 and original
    url = original if use_svg else (thumb or original)
    if not url:
        return None
    try:
        blob = fetch(url, timeout=70)
    except Exception as exc:
        print(f"get fail {filename}: {exc}")
        return None
    tmp = dest_stem.with_suffix(".download")
    tmp.write_bytes(blob)
    kind = sniff(tmp)
    if kind in ("html", "bad") or tmp.stat().st_size < 400:
        tmp.unlink(missing_ok=True)
        return None
    dest: Path | None = None
    if kind == "svg":
        text = blob.decode("utf-8", "replace")
        low = text.lower()
        if "<svg" not in low:
            tmp.unlink(missing_ok=True)
            return None
        if low.count("<image") and "<path" not in low and "<polygon" not in low and "<circle" not in low and "<rect" not in low:
            tmp.unlink(missing_ok=True)
            return None
        # Keep small vectors. Rasterise the heavy ones so the repo stays light and the badge stays sharp at UI size.
        if tmp.stat().st_size > 100_000:
            try:
                import io
                import cairosvg
                from PIL import Image
                png = cairosvg.svg2png(bytestring=blob, output_width=256)
                dest = save_webp(Image.open(io.BytesIO(png)), dest_stem.with_suffix(".webp"))
            except Exception as exc:
                print(f"raster fail {dest_stem.name}: {exc}")
                dest = dest_stem.with_suffix(".svg")
                if tmp.exists():
                    tmp.replace(dest)
        else:
            dest = dest_stem.with_suffix(".svg")
            tmp.replace(dest)
    else:
        from PIL import Image
        dest = save_webp(Image.open(tmp), dest_stem.with_suffix(".webp"))
    tmp.unlink(missing_ok=True)
    if dest:
        for ext in (".svg", ".webp", ".png"):
            other = dest_stem.with_suffix(ext)
            if other != dest and other.exists():
                other.unlink()
    return dest


def wikidata_details(qids: list[str]) -> dict[str, dict]:
    found: dict[str, dict] = {}
    for i in range(0, len(qids), 60):
        chunk = [q for q in qids[i:i + 60] if q.startswith("Q")]
        if not chunk:
            continue
        values = " ".join(f"wd:{q}" for q in chunk)
        query = f"""
PREFIX wd: <http://www.wikidata.org/entity/>
PREFIX wdt: <http://www.wikidata.org/prop/direct/>
PREFIX rdfs: <http://www.w3.org/2000/01/rdf-schema#>
SELECT ?club ?inception ?nick ?venueLabel ?hqLabel WHERE {{
  VALUES ?club {{ {values} }}
  OPTIONAL {{ ?club wdt:P571 ?inception }}
  OPTIONAL {{ ?club wdt:P1449 ?nick . FILTER(LANG(?nick)="en") }}
  OPTIONAL {{ ?club wdt:P115 ?venue . ?venue rdfs:label ?venueLabel . FILTER(LANG(?venueLabel)="en") }}
  OPTIONAL {{ ?club wdt:P159 ?hq . ?hq rdfs:label ?hqLabel . FILTER(LANG(?hqLabel)="en") }}
}}"""
        body = urllib.parse.urlencode({"query": query, "format": "json"}).encode()
        req = urllib.request.Request(
            "https://qlever.dev/api/wikidata",
            data=body,
            headers={"User-Agent": UA, "Accept": "application/sparql-results+json", "Content-Type": "application/x-www-form-urlencoded"},
        )
        with urllib.request.urlopen(req, timeout=90) as res:
            raw = res.read()
        try:
            data = json.loads(raw.decode())
        except json.JSONDecodeError:
            print(f"wikidata batch failed ({len(raw)} bytes): {raw[:180]!r}")
            continue
        for b in data["results"]["bindings"]:
            qid = b["club"]["value"].rsplit("/", 1)[-1]
            row = found.setdefault(qid, {"founded": None, "nickname": "", "stadium": "", "city": ""})
            if "inception" in b and b["inception"]["value"][:4].isdigit():
                year = int(b["inception"]["value"][:4])
                if row["founded"] is None or year < row["founded"]:
                    row["founded"] = year
            if "nick" in b and not row["nickname"]:
                row["nickname"] = b["nick"]["value"]
            if "venueLabel" in b and not row["stadium"]:
                row["stadium"] = b["venueLabel"]["value"]
            if "hqLabel" in b and not row["city"]:
                row["city"] = b["hqLabel"]["value"]
        time.sleep(0.2)
    return found


def season_spans() -> dict[str, dict[str, tuple[int, int]]]:
    """norm(club name) -> league -> (first, last) season start."""
    data = json.loads(PLAYERS.read_text())
    spans: dict[str, dict[str, list[int]]] = {}
    for p in data["players"]:
        for year, row in p["s"].items():
            league = row[10]
            if league not in ("PL", "ES", "DE", "IT"):
                continue
            club = row[1]
            if not club:
                continue
            spans.setdefault(norm(club), {}).setdefault(league, [9999, 0])
            pair = spans[norm(club)][league]
            y = int(year)
            pair[0] = min(pair[0], y)
            pair[1] = max(pair[1], y)
    return {k: {lg: (a, b) for lg, (a, b) in v.items()} for k, v in spans.items()}


def label_span(a: int, b: int) -> str:
    def lab(y: int) -> str:
        return f"{y}/{str((y + 1) % 100).zfill(2)}"
    return lab(a) if a == b else f"{lab(a)}–{lab(b)}"


def main() -> None:
    CREST_DIR.mkdir(parents=True, exist_ok=True)
    LEAGUE_DIR.mkdir(parents=True, exist_ok=True)

    titles = []
    for _lg, _name, wiki, _aliases, _nick, _hon in CLUBS:
        titles.append(wiki)
    info = wiki_batch(titles)
    # Second chance for missing pages.
    for title, page in list(info.items()):
        if page.get("missing") or not page.get("qid"):
            alt = search_title(title)
            if alt and alt != title:
                got = wiki_batch([alt])
                if got.get(alt) and not got[alt].get("missing"):
                    info[title] = got[alt]
                    print(f"search hit {title} -> {alt}")

    spans = season_spans()
    jobs = []
    records = []
    for lg, name, wiki, aliases, nick, honours in CLUBS:
        page = info.get(wiki) or {}
        filename = page.get("image") or ""
        slug = slugify(name)
        # Avoid slug clashes.
        base = slug
        n = 2
        used = {r["slug"] for r in records}
        while slug in used:
            slug = f"{base}-{n}"
            n += 1
        years = []
        for alias in aliases:
            hit = spans.get(norm(alias), {}).get(lg)
            if hit:
                years.append(hit)
        if years:
            span = label_span(min(a for a, _ in years), max(b for _, b in years))
            league_name = {"PL": "Premier League", "ES": "La Liga", "DE": "Bundesliga", "IT": "Serie A"}[lg]
            span_text = f"{league_name} {span}"
        else:
            span_text = ""
        records.append({
            "slug": slug,
            "name": name,
            "league": lg,
            "wiki": wiki,
            "qid": page.get("qid") or "",
            "aliases": aliases,
            "nickname": nick,
            "honours": honours,
            "span": span_text,
            "stadium": page.get("ground") or "",
            "city": "",
            "founded": None,
            "primary": "",
            "secondary": "",
            "file": "",
            "_src": filename,
            "missing_page": bool(page.get("missing")),
        })
        if filename:
            jobs.append((slug, filename))
        else:
            print(f"NO CREST FILE {name} ({wiki})")

    print(f"downloading {len(jobs)} crests")

    def existing(slug: str) -> str:
        stem = CREST_DIR / slug
        for ext in (".svg", ".webp", ".png"):
            path = stem.with_suffix(ext)
            if path.exists() and path.stat().st_size > 400 and sniff(path) in ("svg", "webp", "png"):
                return path.name
        return ""

    def one(job: tuple[str, str]) -> tuple[str, str]:
        slug, filename = job
        have = existing(slug)
        if have:
            return slug, have
        dest = download_file(filename, CREST_DIR / slug)
        time.sleep(0.25)
        return slug, dest.name if dest else ""

    found_files = {}
    # One at a time. Wikimedia 429s a burst, and a crest only has to land once.
    for job in jobs:
        slug, fname = one(job)
        found_files[slug] = fname
        if not fname:
            print(f"download failed {slug}")

    for rec in records:
        rec["file"] = found_files.get(rec["slug"], "")
        rec.pop("_src", None)

    qids = sorted({r["qid"] for r in records if r["qid"]})
    print(f"wikidata details for {len(qids)} clubs")
    details = wikidata_details(qids)
    for rec in records:
        d = details.get(rec["qid"]) or {}
        if not rec["stadium"] and d.get("stadium"):
            rec["stadium"] = d["stadium"]
        if d.get("city"):
            rec["city"] = d["city"]
        if d.get("founded"):
            rec["founded"] = d["founded"]
        if not rec["nickname"] and d.get("nickname"):
            rec["nickname"] = d["nickname"]

    # League badges.
    league_meta = {}
    for code, (lname, filename) in LEAGUES.items():
        dest = download_file(filename, LEAGUE_DIR / {"PL": "premier-league", "ES": "la-liga", "DE": "bundesliga", "IT": "serie-a"}[code])
        if not dest:
            raise SystemExit(f"league badge failed: {code} {filename}")
        league_meta[code] = {"id": code, "name": lname, "file": dest.name}
        print(f"league {code} -> {dest.name} ({dest.stat().st_size} bytes)")

    # Alias index. First registration wins so a more specific club is not overwritten.
    alias: dict[str, str] = {}
    clubs_out = []
    for rec in records:
        clubs_out.append({k: rec[k] for k in (
            "slug", "name", "league", "city", "stadium", "nickname", "primary", "secondary",
            "founded", "honours", "span", "file",
        )})
        for a in [rec["name"], *rec["aliases"]]:
            key = norm(a)
            alias.setdefault(key, rec["slug"])

    # Coverage report against the player file.
    seen = set()
    unmatched = []
    data = json.loads(PLAYERS.read_text())
    for p in data["players"]:
        for row in p["s"].values():
            if row[10] not in ("PL", "ES", "DE", "IT"):
                continue
            club = row[1]
            if not club or club in seen:
                continue
            seen.add(club)
            if norm(club) not in alias and club not in NOISE:
                unmatched.append(f"{row[10]}: {club}")

    meta = {
        "version": 1,
        "note": "Real crests for Premier League, La Liga, Bundesliga and Serie A. Personal hobby build. Other clubs use the generated badge.",
        "leagues": league_meta,
        "clubs": {c["slug"]: c for c in clubs_out},
        "alias": alias,
    }
    OUT_META.write_text(json.dumps(meta, ensure_ascii=False, indent=1) + "\n")
    ok = sum(1 for c in clubs_out if c["file"])
    print(f"clubs {len(clubs_out)} with files {ok}")
    print(f"aliases {len(alias)}")
    print("unmatched", len(unmatched))
    for line in sorted(unmatched):
        print("  UNMATCHED", line)
    missing_detail = [c["name"] for c in clubs_out if not c["file"] or not c["stadium"] or not c["founded"]]
    print("thin records", len(missing_detail))
    for name in missing_detail:
        c = next(x for x in clubs_out if x["name"] == name)
        print(f"  thin {name} file={c['file'] or '-'} stadium={c['stadium'] or '-'} founded={c['founded']}")


if __name__ == "__main__":
    main()
