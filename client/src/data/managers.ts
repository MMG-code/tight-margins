// Managers for the five league data packs (Premier League, La Liga,
// Bundesliga, Serie A, Ligue 1), 1992/93-2025/26.
// Tenure = season-start years managed in the Premier League (main spells).
// Trophies = major trophies won while a Premier League manager
// (L = league title, CL = Champions League, FA = FA Cup,
//  EL = UEFA Cup/Europa League, LC = League Cup, EC = Conference League),
// verified against published champions / FA Cup / EFL Cup winners lists.
// A few pre-2000 trophies are included so early-era wages price reputation.
export type TrophyType = "L" | "CL" | "FA" | "EL" | "LC" | "EC";
export type ManagerLeague = "PL" | "ES" | "DE" | "IT" | "FR";
/** Every playable data pack. Only the first five have manager data. */
export type League = ManagerLeague | "CH" | "L1" | "L2" | "NL" | "SC" | "PT" | "TR" | "BE" | "GR" | "EK" | "MLS" | "LU";
const MANAGER_LEAGUES: League[] = ["PL", "ES", "DE", "IT", "FR"];
export interface Manager {
  name: string;
  club: string;
  league: ManagerLeague;
  from: number;
  to: number;
  trophies: [number, TrophyType][];
}
type RawManager = Omit<Manager, "league">;

const PL_MANAGERS: RawManager[] = [
  { name: "Alex Ferguson", club: "Man Utd", from: 1992, to: 2012, trophies: [[1992,"L"],[1993,"L"],[1993,"FA"],[1995,"L"],[1995,"FA"],[1996,"L"],[1998,"L"],[1998,"FA"],[1998,"CL"],[1999,"L"],[2000,"L"],[2002,"L"],[2003,"FA"],[2005,"LC"],[2006,"L"],[2007,"L"],[2007,"CL"],[2008,"L"],[2008,"LC"],[2009,"LC"],[2010,"L"],[2012,"L"]] },
  { name: "Arsène Wenger", club: "Arsenal", from: 1996, to: 2017, trophies: [[1997,"L"],[1997,"FA"],[2001,"L"],[2001,"FA"],[2002,"FA"],[2003,"L"],[2004,"FA"],[2013,"FA"],[2014,"FA"],[2016,"FA"]] },
  { name: "Gérard Houllier", club: "Liverpool", from: 1998, to: 2003, trophies: [[2000,"FA"],[2000,"LC"],[2000,"EL"],[2002,"LC"]] },
  { name: "José Mourinho", club: "Chelsea", from: 2004, to: 2020, trophies: [[2004,"L"],[2004,"LC"],[2005,"L"],[2006,"FA"],[2006,"LC"],[2014,"L"],[2014,"LC"],[2016,"LC"],[2016,"EL"]] },
  { name: "Rafael Benítez", club: "Liverpool", from: 2004, to: 2021, trophies: [[2004,"CL"],[2005,"FA"],[2012,"EL"]] },
  { name: "Carlo Ancelotti", club: "Chelsea", from: 2009, to: 2020, trophies: [[2009,"L"],[2009,"FA"]] },
  { name: "Roberto Mancini", club: "Man City", from: 2009, to: 2012, trophies: [[2010,"FA"],[2011,"L"]] },
  { name: "Manuel Pellegrini", club: "Man City", from: 2013, to: 2019, trophies: [[2013,"L"],[2013,"LC"],[2015,"LC"]] },
  { name: "Claudio Ranieri", club: "Chelsea", from: 2000, to: 2021, trophies: [[2015,"L"]] },
  { name: "Antonio Conte", club: "Chelsea", from: 2016, to: 2022, trophies: [[2016,"L"],[2017,"FA"]] },
  { name: "Pep Guardiola", club: "Man City", from: 2016, to: 2025, trophies: [[2017,"L"],[2017,"LC"],[2018,"L"],[2018,"FA"],[2018,"LC"],[2019,"LC"],[2020,"L"],[2020,"LC"],[2021,"L"],[2022,"L"],[2022,"FA"],[2022,"CL"],[2023,"L"],[2025,"FA"],[2025,"LC"]] },
  { name: "Jürgen Klopp", club: "Liverpool", from: 2015, to: 2023, trophies: [[2018,"CL"],[2019,"L"],[2021,"FA"],[2021,"LC"],[2023,"LC"]] },
  { name: "Mikel Arteta", club: "Arsenal", from: 2019, to: 2025, trophies: [[2019,"FA"],[2025,"L"]] },
  { name: "Arne Slot", club: "Liverpool", from: 2024, to: 2025, trophies: [[2024,"L"]] },
  { name: "Thomas Tuchel", club: "Chelsea", from: 2020, to: 2022, trophies: [[2020,"CL"]] },
  { name: "Maurizio Sarri", club: "Chelsea", from: 2018, to: 2018, trophies: [[2018,"EL"]] },
  { name: "Ange Postecoglou", club: "Spurs", from: 2023, to: 2024, trophies: [[2024,"EL"]] },
  { name: "Oliver Glasner", club: "Crystal Palace", from: 2023, to: 2025, trophies: [[2024,"FA"],[2025,"EC"]] },
  { name: "Erik ten Hag", club: "Man Utd", from: 2022, to: 2024, trophies: [[2022,"LC"],[2023,"FA"]] },
  { name: "Eddie Howe", club: "Newcastle", from: 2015, to: 2025, trophies: [[2024,"LC"]] },
  { name: "Brendan Rodgers", club: "Leicester", from: 2012, to: 2022, trophies: [[2020,"FA"]] },
  { name: "Roberto Martínez", club: "Wigan", from: 2009, to: 2015, trophies: [[2012,"FA"]] },
  { name: "Louis van Gaal", club: "Man Utd", from: 2014, to: 2015, trophies: [[2015,"FA"]] },
  { name: "Roberto Di Matteo", club: "Chelsea", from: 2011, to: 2012, trophies: [[2011,"FA"],[2011,"CL"]] },
  { name: "Guus Hiddink", club: "Chelsea", from: 2008, to: 2015, trophies: [[2008,"FA"]] },
  { name: "Harry Redknapp", club: "West Ham", from: 1994, to: 2014, trophies: [[2007,"FA"]] },
  { name: "David Moyes", club: "Everton", from: 2002, to: 2023, trophies: [[2022,"EC"]] },
  { name: "Kenny Dalglish", club: "Liverpool", from: 2010, to: 2011, trophies: [[2011,"LC"]] },
  { name: "Steve McClaren", club: "Middlesbrough", from: 2001, to: 2015, trophies: [[2003,"LC"]] },
  { name: "Graeme Souness", club: "Blackburn", from: 2001, to: 2005, trophies: [[2001,"LC"]] },
  { name: "Juande Ramos", club: "Spurs", from: 2007, to: 2008, trophies: [[2007,"LC"]] },
  { name: "Alex McLeish", club: "Birmingham", from: 2007, to: 2011, trophies: [[2010,"LC"]] },
  { name: "Michael Laudrup", club: "Swansea", from: 2012, to: 2013, trophies: [[2012,"LC"]] },
  { name: "Martin O'Neill", club: "Leicester", from: 1995, to: 2012, trophies: [[1996,"LC"],[1999,"LC"]] },
  { name: "Enzo Maresca", club: "Chelsea", from: 2024, to: 2025, trophies: [[2024,"EC"]] },
  // Managers without a major trophy in the era: cheap wages, pure gamble.
  { name: "Bobby Robson", club: "Newcastle", from: 1999, to: 2004, trophies: [] },
  { name: "Alan Curbishley", club: "Charlton", from: 2000, to: 2007, trophies: [] },
  { name: "Gordon Strachan", club: "Southampton", from: 2000, to: 2003, trophies: [] },
  { name: "Peter Reid", club: "Sunderland", from: 2000, to: 2002, trophies: [] },
  { name: "Kevin Keegan", club: "Man City", from: 2002, to: 2004, trophies: [] },
  { name: "Chris Coleman", club: "Fulham", from: 2003, to: 2006, trophies: [] },
  { name: "Sam Allardyce", club: "Bolton", from: 2001, to: 2022, trophies: [] },
  { name: "Mark Hughes", club: "Blackburn", from: 2004, to: 2018, trophies: [] },
  { name: "Steve Bruce", club: "Birmingham", from: 2002, to: 2021, trophies: [] },
  { name: "Alan Pardew", club: "Newcastle", from: 2005, to: 2017, trophies: [] },
  { name: "Tony Pulis", club: "Stoke", from: 2008, to: 2017, trophies: [] },
  { name: "Roy Hodgson", club: "Fulham", from: 2007, to: 2023, trophies: [] },
  { name: "Neil Warnock", club: "Sheff Utd", from: 2006, to: 2018, trophies: [] },
  { name: "Owen Coyle", club: "Bolton", from: 2009, to: 2011, trophies: [] },
  { name: "Ian Holloway", club: "Blackpool", from: 2010, to: 2012, trophies: [] },
  { name: "Paul Lambert", club: "Norwich", from: 2011, to: 2017, trophies: [] },
  { name: "Sean Dyche", club: "Burnley", from: 2014, to: 2024, trophies: [] },
  { name: "Ronald Koeman", club: "Southampton", from: 2014, to: 2017, trophies: [] },
  { name: "Slaven Bilić", club: "West Ham", from: 2015, to: 2019, trophies: [] },
  { name: "Marco Silva", club: "Fulham", from: 2016, to: 2025, trophies: [] },
  { name: "Mauricio Pochettino", club: "Spurs", from: 2013, to: 2023, trophies: [] },
  { name: "Unai Emery", club: "Aston Villa", from: 2018, to: 2025, trophies: [[2025,"EL"]] },
  { name: "Marcelo Bielsa", club: "Leeds", from: 2020, to: 2021, trophies: [] },
  { name: "Ole Gunnar Solskjær", club: "Man Utd", from: 2018, to: 2021, trophies: [] },
  { name: "Frank Lampard", club: "Chelsea", from: 2019, to: 2022, trophies: [] },
  { name: "Graham Potter", club: "Brighton", from: 2019, to: 2024, trophies: [] },
  { name: "Nuno Espírito Santo", club: "Wolves", from: 2018, to: 2025, trophies: [] },
  { name: "Thomas Frank", club: "Brentford", from: 2021, to: 2025, trophies: [] },
  { name: "Roberto De Zerbi", club: "Brighton", from: 2022, to: 2023, trophies: [] },
  { name: "Andoni Iraola", club: "Bournemouth", from: 2023, to: 2025, trophies: [] },
  { name: "Ruben Amorim", club: "Man Utd", from: 2024, to: 2025, trophies: [] },
  { name: "Fabian Hürzeler", club: "Brighton", from: 2024, to: 2025, trophies: [] },
  { name: "Kieran McKenna", club: "Ipswich", from: 2024, to: 2024, trophies: [] },
  { name: "Daniel Farke", club: "Norwich", from: 2019, to: 2025, trophies: [] },
  { name: "Chris Wilder", club: "Sheff Utd", from: 2019, to: 2023, trophies: [] },
  { name: "Steve Cooper", club: "Nottm Forest", from: 2022, to: 2024, trophies: [] },
  { name: "Patrick Vieira", club: "Crystal Palace", from: 2021, to: 2023, trophies: [] },
  { name: "Julen Lopetegui", club: "Wolves", from: 2022, to: 2024, trophies: [] },
];

// 1990s Premier League managers.
const PL_90S: RawManager[] = [
  { name: "Kenny Dalglish", club: "Blackburn", from: 1992, to: 1995, trophies: [[1994,"L"]] },
  { name: "Kevin Keegan", club: "Newcastle", from: 1992, to: 1996, trophies: [] },
  { name: "George Graham", club: "Arsenal", from: 1992, to: 1994, trophies: [[1992,"FA"],[1992,"LC"]] },
  { name: "Ron Atkinson", club: "Aston Villa", from: 1992, to: 1994, trophies: [[1993,"LC"]] },
  { name: "Howard Wilkinson", club: "Leeds", from: 1992, to: 1996, trophies: [[1991,"L"]] },
  { name: "Joe Kinnear", club: "Wimbledon", from: 1992, to: 1999, trophies: [] },
  { name: "Trevor Francis", club: "Sheff Wed", from: 1992, to: 1995, trophies: [] },
  { name: "Glenn Hoddle", club: "Chelsea", from: 1993, to: 1996, trophies: [] },
  { name: "Roy Evans", club: "Liverpool", from: 1994, to: 1998, trophies: [[1994,"LC"]] },
  { name: "Brian Little", club: "Aston Villa", from: 1994, to: 1998, trophies: [[1995,"LC"]] },
  { name: "Bryan Robson", club: "Middlesbrough", from: 1994, to: 2000, trophies: [] },
  { name: "Gerry Francis", club: "Spurs", from: 1994, to: 1997, trophies: [] },
  { name: "Jim Smith", club: "Derby", from: 1995, to: 2001, trophies: [] },
  { name: "John Gregory", club: "Aston Villa", from: 1998, to: 2002, trophies: [] },
  { name: "Walter Smith", club: "Everton", from: 1998, to: 2002, trophies: [] },
];

// La Liga managers. FA = Copa del Rey in this pack; there is no League
// Cup. Trophies verified against published La Liga champions and Copa
// del Rey winners lists, plus European Cup / Champions League and
// UEFA Cup / Europa League wins by Spanish clubs.
const ES_MANAGERS: RawManager[] = [
  { name: "Johan Cruyff", club: "Barcelona", from: 1992, to: 1995, trophies: [[1990,"L"],[1991,"L"],[1991,"CL"],[1992,"L"],[1993,"L"]] },
  { name: "Benito Floro", club: "Real Madrid", from: 1992, to: 1993, trophies: [] },
  { name: "John Toshack", club: "Real Sociedad", from: 1992, to: 1999, trophies: [] },
  { name: "Luis Aragonés", club: "Atlético Madrid", from: 1992, to: 2003, trophies: [[1991,"FA"]] },
  { name: "Arsenio Iglesias", club: "Deportivo", from: 1992, to: 1995, trophies: [[1994,"FA"]] },
  { name: "Jorge Valdano", club: "Real Madrid", from: 1992, to: 1995, trophies: [[1994,"L"]] },
  { name: "Radomir Antić", club: "Atlético Madrid", from: 1992, to: 1997, trophies: [[1995,"L"],[1995,"FA"]] },
  { name: "Víctor Fernández", club: "Zaragoza", from: 1993, to: 2000, trophies: [[1993,"FA"]] },
  { name: "Lorenzo Serra Ferrer", club: "Real Betis", from: 1994, to: 2006, trophies: [[2004,"FA"]] },
  { name: "Fabio Capello", club: "Real Madrid", from: 1996, to: 1996, trophies: [[1996,"L"]] },
  { name: "Fabio Capello", club: "Real Madrid", from: 2006, to: 2006, trophies: [[2006,"L"]] },
  { name: "Bobby Robson", club: "Barcelona", from: 1996, to: 1996, trophies: [[1996,"FA"]] },
  { name: "Louis van Gaal", club: "Barcelona", from: 1997, to: 1999, trophies: [[1997,"L"],[1997,"FA"],[1998,"L"]] },
  { name: "Jupp Heynckes", club: "Real Madrid", from: 1997, to: 1997, trophies: [[1997,"CL"]] },
  { name: "Javier Irureta", club: "Deportivo", from: 1998, to: 2004, trophies: [[1999,"L"],[2001,"FA"]] },
  { name: "Vicente del Bosque", club: "Real Madrid", from: 1999, to: 2002, trophies: [[1999,"CL"],[2000,"L"],[2001,"CL"],[2002,"L"]] },
  { name: "Héctor Cúper", club: "Valencia", from: 1999, to: 2001, trophies: [] },
  { name: "Rafael Benítez", club: "Valencia", from: 2001, to: 2003, trophies: [[2001,"L"],[2003,"L"],[2003,"EL"]] },
  { name: "Gregorio Manzano", club: "Mallorca", from: 2002, to: 2011, trophies: [[2002,"FA"]] },
  { name: "Javier Aguirre", club: "Osasuna", from: 2002, to: 2024, trophies: [] },
  { name: "Frank Rijkaard", club: "Barcelona", from: 2003, to: 2007, trophies: [[2004,"L"],[2005,"L"],[2005,"CL"]] },
  { name: "Manuel Pellegrini", club: "Villarreal", from: 2004, to: 2025, trophies: [[2021,"FA"]] },
  { name: "Juande Ramos", club: "Sevilla", from: 2005, to: 2007, trophies: [[2005,"EL"],[2006,"EL"],[2006,"FA"]] },
  { name: "Quique Sánchez Flores", club: "Valencia", from: 2005, to: 2010, trophies: [[2009,"EL"]] },
  { name: "Bernd Schuster", club: "Real Madrid", from: 2007, to: 2008, trophies: [[2007,"L"]] },
  { name: "Ronald Koeman", club: "Valencia", from: 2007, to: 2007, trophies: [[2007,"FA"]] },
  { name: "Ronald Koeman", club: "Barcelona", from: 2020, to: 2021, trophies: [[2020,"FA"]] },
  { name: "Pep Guardiola", club: "Barcelona", from: 2008, to: 2011, trophies: [[2008,"L"],[2008,"FA"],[2008,"CL"],[2009,"L"],[2010,"L"],[2010,"CL"],[2011,"FA"]] },
  { name: "Mauricio Pochettino", club: "Espanyol", from: 2009, to: 2012, trophies: [] },
  { name: "José Mourinho", club: "Real Madrid", from: 2010, to: 2012, trophies: [[2010,"FA"],[2011,"L"]] },
  { name: "Marcelo Bielsa", club: "Athletic Bilbao", from: 2011, to: 2012, trophies: [] },
  { name: "Diego Simeone", club: "Atlético Madrid", from: 2011, to: 2025, trophies: [[2011,"EL"],[2012,"FA"],[2013,"L"],[2017,"EL"],[2020,"L"]] },
  { name: "Tito Vilanova", club: "Barcelona", from: 2012, to: 2012, trophies: [[2012,"L"]] },
  { name: "Carlo Ancelotti", club: "Real Madrid", from: 2013, to: 2024, trophies: [[2013,"CL"],[2013,"FA"],[2021,"L"],[2021,"CL"],[2022,"FA"],[2023,"L"],[2023,"CL"]] },
  { name: "Unai Emery", club: "Sevilla", from: 2013, to: 2022, trophies: [[2013,"EL"],[2014,"EL"],[2015,"EL"],[2020,"EL"]] },
  { name: "Pellegrino Matarazzo", club: "Real Sociedad", from: 2025, to: 2025, trophies: [[2025,"FA"]] },
  { name: "Luis Enrique", club: "Barcelona", from: 2014, to: 2016, trophies: [[2014,"L"],[2014,"FA"],[2014,"CL"],[2015,"L"],[2015,"FA"],[2016,"FA"]] },
  { name: "Zinedine Zidane", club: "Real Madrid", from: 2015, to: 2020, trophies: [[2015,"CL"],[2016,"L"],[2016,"CL"],[2017,"CL"],[2019,"L"]] },
  { name: "José Bordalás", club: "Getafe", from: 2016, to: 2025, trophies: [] },
  { name: "Ernesto Valverde", club: "Barcelona", from: 2017, to: 2025, trophies: [[2017,"L"],[2017,"FA"],[2018,"L"],[2023,"FA"]] },
  { name: "Marcelino", club: "Valencia", from: 2017, to: 2019, trophies: [[2018,"FA"]] },
  { name: "Quique Setién", club: "Real Betis", from: 2017, to: 2020, trophies: [] },
  { name: "Imanol Alguacil", club: "Real Sociedad", from: 2018, to: 2024, trophies: [[2019,"FA"]] },
  { name: "Jagoba Arrasate", club: "Osasuna", from: 2018, to: 2025, trophies: [] },
  { name: "Julen Lopetegui", club: "Sevilla", from: 2019, to: 2022, trophies: [[2019,"EL"]] },
  { name: "Xavi Hernández", club: "Barcelona", from: 2021, to: 2023, trophies: [[2022,"L"]] },
  { name: "Míchel", club: "Girona", from: 2021, to: 2025, trophies: [] },
  { name: "José Luis Mendilibar", club: "Sevilla", from: 2022, to: 2023, trophies: [[2022,"EL"]] },
  { name: "Hansi Flick", club: "Barcelona", from: 2024, to: 2025, trophies: [[2024,"L"],[2024,"FA"],[2025,"L"]] },
];


// Bundesliga managers. FA = DFB-Pokal in this pack; no League Cup.
// Trophies verified against published Bundesliga champions and
// DFB-Pokal winners lists, plus European wins by German clubs.
const DE_MANAGERS: RawManager[] = [
  { name: "Christoph Daum", club: "Stuttgart", from: 1992, to: 2000, trophies: [[1991,"L"]] },
  { name: "Otto Rehhagel", club: "Werder Bremen", from: 1992, to: 1999, trophies: [[1992,"L"],[1993,"FA"],[1997,"L"]] },
  { name: "Franz Beckenbauer", club: "Bayern Munich", from: 1993, to: 1995, trophies: [[1993,"L"]] },
  { name: "Ottmar Hitzfeld", club: "Dortmund", from: 1992, to: 2007, trophies: [[1994,"L"],[1995,"L"],[1996,"CL"],[1998,"L"],[1999,"L"],[1999,"FA"],[2000,"L"],[2000,"CL"],[2002,"L"],[2002,"FA"],[2007,"L"],[2007,"FA"]] },
  { name: "Giovanni Trapattoni", club: "Bayern Munich", from: 1994, to: 1997, trophies: [[1996,"L"],[1997,"FA"]] },
  { name: "Huub Stevens", club: "Schalke", from: 1996, to: 2012, trophies: [[1996,"EL"],[2000,"FA"],[2001,"FA"]] },
  { name: "Erich Ribbeck", club: "Leverkusen", from: 1992, to: 1995, trophies: [] },
  { name: "Dragoslav Stepanović", club: "Leverkusen", from: 1992, to: 1995, trophies: [[1992,"FA"]] },
  { name: "Bernd Krauss", club: "Gladbach", from: 1992, to: 2000, trophies: [[1994,"FA"]] },
  { name: "Joachim Löw", club: "Stuttgart", from: 1996, to: 1997, trophies: [[1996,"FA"]] },
  { name: "Thomas Schaaf", club: "Werder Bremen", from: 1998, to: 2014, trophies: [[1998,"FA"],[2003,"L"],[2003,"FA"],[2008,"FA"]] },
  { name: "Matthias Sammer", club: "Dortmund", from: 2000, to: 2004, trophies: [[2001,"L"]] },
  { name: "Klaus Toppmöller", club: "Leverkusen", from: 2001, to: 2002, trophies: [] },
  { name: "Felix Magath", club: "Bayern Munich", from: 1993, to: 2012, trophies: [[2004,"L"],[2004,"FA"],[2005,"L"],[2005,"FA"],[2008,"L"]] },
  { name: "Armin Veh", club: "Stuttgart", from: 2006, to: 2014, trophies: [[2006,"L"]] },
  { name: "Louis van Gaal", club: "Bayern Munich", from: 2009, to: 2010, trophies: [[2009,"L"],[2009,"FA"]] },
  { name: "Jürgen Klopp", club: "Dortmund", from: 2001, to: 2014, trophies: [[2010,"L"],[2011,"L"],[2011,"FA"]] },
  { name: "Jupp Heynckes", club: "Bayern Munich", from: 1992, to: 2017, trophies: [[2012,"L"],[2012,"FA"],[2012,"CL"],[2017,"L"]] },
  { name: "Pep Guardiola", club: "Bayern Munich", from: 2013, to: 2015, trophies: [[2013,"L"],[2013,"FA"],[2014,"L"],[2015,"L"],[2015,"FA"]] },
  { name: "Dieter Hecking", club: "Wolfsburg", from: 2006, to: 2019, trophies: [[2014,"FA"]] },
  { name: "Carlo Ancelotti", club: "Bayern Munich", from: 2016, to: 2017, trophies: [[2016,"L"]] },
  { name: "Thomas Tuchel", club: "Dortmund", from: 2009, to: 2023, trophies: [[2016,"FA"],[2022,"L"]] },
  { name: "Niko Kovač", club: "Bayern Munich", from: 2016, to: 2025, trophies: [[2017,"FA"],[2018,"L"],[2018,"FA"]] },
  { name: "Hansi Flick", club: "Bayern Munich", from: 2019, to: 2020, trophies: [[2019,"L"],[2019,"FA"],[2019,"CL"],[2020,"L"]] },
  { name: "Julian Nagelsmann", club: "Bayern Munich", from: 2016, to: 2022, trophies: [[2021,"L"]] },
  { name: "Edin Terzić", club: "Dortmund", from: 2020, to: 2023, trophies: [[2020,"FA"]] },
  { name: "Domenico Tedesco", club: "Leipzig", from: 2017, to: 2022, trophies: [[2021,"FA"]] },
  { name: "Marco Rose", club: "Leipzig", from: 2019, to: 2024, trophies: [[2022,"FA"]] },
  { name: "Oliver Glasner", club: "Frankfurt", from: 2019, to: 2022, trophies: [[2021,"EL"]] },
  { name: "Xabi Alonso", club: "Leverkusen", from: 2022, to: 2024, trophies: [[2023,"L"],[2023,"FA"]] },
  { name: "Sebastian Hoeneß", club: "Stuttgart", from: 2020, to: 2025, trophies: [[2024,"FA"]] },
  { name: "Vincent Kompany", club: "Bayern Munich", from: 2024, to: 2025, trophies: [[2024,"L"],[2025,"L"],[2025,"FA"]] },
  { name: "Hans Meyer", club: "Nürnberg", from: 1999, to: 2008, trophies: [[2006,"FA"]] },
  { name: "Ralf Rangnick", club: "Schalke", from: 1999, to: 2018, trophies: [[2010,"FA"]] },
  // No major trophy in the era: cheap wages, pure gamble.
  { name: "Winfried Schäfer", club: "Karlsruhe", from: 1992, to: 1997, trophies: [] },
  { name: "Volker Finke", club: "Freiburg", from: 1992, to: 2006, trophies: [] },
  { name: "Bernd Schuster", club: "Cologne", from: 1997, to: 1998, trophies: [] },
  { name: "Christoph Daum", club: "Leverkusen", from: 1996, to: 1999, trophies: [] },
  { name: "Ewald Lienen", club: "Hamburg", from: 1993, to: 2010, trophies: [] },
  { name: "Huub Stevens", club: "Hertha Berlin", from: 2002, to: 2003, trophies: [] },
  { name: "Klaus Augenthaler", club: "Leverkusen", from: 2003, to: 2005, trophies: [] },
  { name: "Jürgen Röber", club: "Wolfsburg", from: 1994, to: 2006, trophies: [] },
  { name: "Mirko Slomka", club: "Hannover", from: 2006, to: 2013, trophies: [] },
  { name: "Christian Streich", club: "Freiburg", from: 2011, to: 2023, trophies: [] },
  { name: "Lucien Favre", club: "Gladbach", from: 2007, to: 2020, trophies: [] },
  { name: "Markus Weinzierl", club: "Augsburg", from: 2012, to: 2018, trophies: [] },
  { name: "André Breitenreiter", club: "Paderborn", from: 2013, to: 2019, trophies: [] },
  { name: "Peter Stöger", club: "Cologne", from: 2013, to: 2017, trophies: [] },
  { name: "Adi Hütter", club: "Frankfurt", from: 2018, to: 2022, trophies: [] },
  { name: "Florian Kohfeldt", club: "Werder Bremen", from: 2017, to: 2021, trophies: [] },
  { name: "Steffen Baumgart", club: "Cologne", from: 2021, to: 2023, trophies: [] },
  { name: "Urs Fischer", club: "Union Berlin", from: 2019, to: 2023, trophies: [] },
  { name: "Bo Svensson", club: "Mainz", from: 2021, to: 2023, trophies: [] },
];

// Serie A managers. FA = Coppa Italia in this pack; no League Cup.
// Trophies verified against published Serie A champions and Coppa
// Italia winners lists, plus European wins by Italian clubs.
const IT_MANAGERS: RawManager[] = [
  { name: "Fabio Capello", club: "Milan", from: 1992, to: 2005, trophies: [[1992,"L"],[1993,"L"],[1993,"CL"],[1995,"L"],[2000,"L"]] },
  { name: "Marcello Lippi", club: "Juventus", from: 1992, to: 2003, trophies: [[1994,"L"],[1994,"FA"],[1995,"CL"],[1996,"L"],[1997,"L"],[2001,"L"],[2002,"L"]] },
  { name: "Giovanni Trapattoni", club: "Juventus", from: 1992, to: 1998, trophies: [[1992,"EL"]] },
  { name: "Sven-Göran Eriksson", club: "Lazio", from: 1992, to: 2000, trophies: [[1993,"FA"],[1997,"FA"],[1999,"L"],[1999,"FA"]] },
  { name: "Carlo Ancelotti", club: "Milan", from: 1995, to: 2008, trophies: [[2002,"CL"],[2002,"FA"],[2003,"L"],[2006,"CL"]] },
  { name: "Alberto Malesani", club: "Parma", from: 1997, to: 2001, trophies: [[1998,"FA"],[1998,"EL"]] },
  { name: "Claudio Ranieri", club: "Fiorentina", from: 1992, to: 2024, trophies: [[1995,"FA"]] },
  { name: "Roberto Mancini", club: "Inter", from: 2002, to: 2015, trophies: [[2003,"FA"],[2004,"FA"],[2005,"L"],[2005,"FA"],[2006,"L"],[2007,"L"]] },
  { name: "Luciano Spalletti", club: "Roma", from: 1997, to: 2024, trophies: [[2006,"FA"],[2007,"FA"],[2022,"L"]] },
  { name: "José Mourinho", club: "Inter", from: 2008, to: 2023, trophies: [[2008,"L"],[2009,"L"],[2009,"FA"],[2009,"CL"],[2021,"EC"]] },
  { name: "Massimiliano Allegri", club: "Juventus", from: 2008, to: 2025, trophies: [[2010,"L"],[2014,"L"],[2014,"FA"],[2015,"L"],[2015,"FA"],[2016,"L"],[2016,"FA"],[2017,"L"],[2017,"FA"],[2018,"L"],[2023,"FA"]] },
  { name: "Antonio Conte", club: "Juventus", from: 2009, to: 2024, trophies: [[2011,"L"],[2012,"L"],[2013,"L"],[2020,"L"],[2024,"L"]] },
  { name: "Maurizio Sarri", club: "Juventus", from: 2014, to: 2025, trophies: [[2019,"L"]] },
  { name: "Stefano Pioli", club: "Milan", from: 2010, to: 2024, trophies: [[2021,"L"]] },
  { name: "Simone Inzaghi", club: "Inter", from: 2016, to: 2024, trophies: [[2018,"FA"],[2021,"FA"],[2022,"FA"],[2023,"L"]] },
  { name: "Gian Piero Gasperini", club: "Atalanta", from: 2007, to: 2025, trophies: [[2023,"EL"]] },
  { name: "Vincenzo Italiano", club: "Bologna", from: 2019, to: 2025, trophies: [[2024,"FA"]] },
  { name: "Cristian Chivu", club: "Inter", from: 2025, to: 2025, trophies: [[2025,"L"],[2025,"FA"]] },
  { name: "Walter Mazzarri", club: "Napoli", from: 2003, to: 2023, trophies: [[2011,"FA"]] },
  { name: "Rafael Benítez", club: "Napoli", from: 2010, to: 2014, trophies: [[2013,"FA"]] },
  { name: "Gennaro Gattuso", club: "Napoli", from: 2017, to: 2022, trophies: [[2019,"FA"]] },
  { name: "Andrea Pirlo", club: "Juventus", from: 2020, to: 2020, trophies: [[2020,"FA"]] },
  { name: "Leonardo", club: "Inter", from: 2009, to: 2010, trophies: [[2010,"FA"]] },
  { name: "Delio Rossi", club: "Lazio", from: 2005, to: 2015, trophies: [[2008,"FA"]] },
  { name: "Vladimir Petković", club: "Lazio", from: 2012, to: 2013, trophies: [[2012,"FA"]] },
  { name: "Fatih Terim", club: "Fiorentina", from: 2000, to: 2001, trophies: [] },
  { name: "Renzo Ulivieri", club: "Parma", from: 1992, to: 2001, trophies: [] },
  { name: "Nevio Scala", club: "Parma", from: 1992, to: 1995, trophies: [] },
  { name: "Ottavio Bianchi", club: "Roma", from: 1992, to: 1992, trophies: [] },
  { name: "Zdeněk Zeman", club: "Lazio", from: 1992, to: 2014, trophies: [] },
  { name: "Luigi Simoni", club: "Inter", from: 1997, to: 1998, trophies: [[1997,"EL"]] },
  { name: "Héctor Cúper", club: "Inter", from: 2001, to: 2007, trophies: [] },
  { name: "Alberto Zaccheroni", club: "Milan", from: 1996, to: 2013, trophies: [[1998,"L"]] },
  { name: "Dino Zoff", club: "Lazio", from: 1992, to: 2000, trophies: [] },
  { name: "Gianluca Vialli", club: "Chelsea", from: 1998, to: 2000, trophies: [[1997,"LC"],[1999,"FA"]] },
  { name: "Cesare Prandelli", club: "Fiorentina", from: 2002, to: 2019, trophies: [] },
  { name: "Walter Novellino", club: "Sampdoria", from: 1998, to: 2013, trophies: [] },
  { name: "Delneri", club: "Chievo", from: 2001, to: 2017, trophies: [] },
  { name: "Francesco Guidolin", club: "Udinese", from: 1992, to: 2014, trophies: [] },
  { name: "Edoardo Reja", club: "Napoli", from: 2005, to: 2021, trophies: [] },
  { name: "Sinisa Mihajlović", club: "Bologna", from: 2008, to: 2022, trophies: [] },
  { name: "Rudi Garcia", club: "Roma", from: 2013, to: 2023, trophies: [] },
  { name: "Vincenzo Montella", club: "Fiorentina", from: 2011, to: 2019, trophies: [] },
  { name: "Eusebio Di Francesco", club: "Roma", from: 2012, to: 2023, trophies: [] },
  { name: "Marco Giampaolo", club: "Sampdoria", from: 2004, to: 2022, trophies: [] },
  { name: "Ivan Jurić", club: "Torino", from: 2016, to: 2024, trophies: [] },
  { name: "Thiago Motta", club: "Bologna", from: 2019, to: 2024, trophies: [] },
  { name: "Daniele De Rossi", club: "Roma", from: 2023, to: 2024, trophies: [] },
  { name: "Paulo Fonseca", club: "Milan", from: 2019, to: 2024, trophies: [] },
];

// Ligue 1 managers. FA = Coupe de France in this pack; no League
// Cup. Trophies verified against published Ligue 1 champions and
// Coupe de France winners lists, plus European wins by French clubs.
const FR_MANAGERS: RawManager[] = [
  { name: "Raymond Goethals", club: "Marseille", from: 1992, to: 1992, trophies: [[1992,"CL"]] },
  { name: "Artur Jorge", club: "PSG", from: 1992, to: 1993, trophies: [[1992,"FA"],[1993,"L"]] },
  { name: "Jean-Claude Suaudeau", club: "Nantes", from: 1992, to: 1996, trophies: [[1994,"L"]] },
  { name: "Guy Roux", club: "Auxerre", from: 1992, to: 2004, trophies: [[1993,"FA"],[1995,"L"],[1995,"FA"],[2002,"FA"],[2004,"FA"]] },
  { name: "Jean Tigana", club: "Monaco", from: 1995, to: 1998, trophies: [[1996,"L"]] },
  { name: "Daniel Leclercq", club: "Lens", from: 1997, to: 1998, trophies: [[1997,"L"]] },
  { name: "Élie Baup", club: "Bordeaux", from: 1998, to: 2013, trophies: [[1998,"L"]] },
  { name: "Claude Puel", club: "Monaco", from: 1999, to: 2020, trophies: [[1999,"L"]] },
  { name: "Raynald Denoueix", club: "Nantes", from: 1997, to: 2001, trophies: [[1998,"FA"],[1999,"FA"],[2000,"L"]] },
  { name: "Jacques Santini", club: "Lyon", from: 2000, to: 2001, trophies: [[2001,"L"]] },
  { name: "Paul Le Guen", club: "Lyon", from: 2002, to: 2009, trophies: [[2002,"L"],[2003,"L"],[2004,"L"]] },
  { name: "Gérard Houllier", club: "Lyon", from: 2005, to: 2006, trophies: [[2005,"L"],[2006,"L"]] },
  { name: "Alain Perrin", club: "Lyon", from: 2002, to: 2010, trophies: [[2006,"FA"],[2007,"L"],[2007,"FA"]] },
  { name: "Laurent Blanc", club: "PSG", from: 2007, to: 2015, trophies: [[2008,"L"],[2013,"L"],[2014,"L"],[2014,"FA"],[2015,"L"],[2015,"FA"]] },
  { name: "Didier Deschamps", club: "Marseille", from: 2001, to: 2011, trophies: [[2009,"L"]] },
  { name: "Rudi Garcia", club: "Lille", from: 2008, to: 2019, trophies: [[2010,"L"],[2010,"FA"]] },
  { name: "René Girard", club: "Montpellier", from: 2009, to: 2015, trophies: [[2011,"L"]] },
  { name: "Carlo Ancelotti", club: "PSG", from: 2011, to: 2012, trophies: [[2012,"L"]] },
  { name: "Leonardo Jardim", club: "Monaco", from: 2014, to: 2019, trophies: [[2016,"L"]] },
  { name: "Unai Emery", club: "PSG", from: 2016, to: 2017, trophies: [[2016,"FA"],[2017,"L"],[2017,"FA"]] },
  { name: "Thomas Tuchel", club: "PSG", from: 2018, to: 2020, trophies: [[2018,"L"],[2019,"L"],[2019,"FA"]] },
  { name: "Christophe Galtier", club: "Lille", from: 2009, to: 2022, trophies: [[2020,"L"],[2022,"L"]] },
  { name: "Mauricio Pochettino", club: "PSG", from: 2021, to: 2021, trophies: [[2021,"L"]] },
  { name: "Luis Enrique", club: "PSG", from: 2023, to: 2025, trophies: [[2023,"L"],[2023,"FA"],[2024,"L"],[2024,"FA"],[2024,"CL"],[2025,"L"],[2025,"CL"]] },
  { name: "Pierre Sage", club: "Lens", from: 2023, to: 2025, trophies: [[2025,"FA"]] },
  { name: "Luis Fernandez", club: "PSG", from: 1994, to: 2000, trophies: [[1994,"FA"]] },
  { name: "Alain Giresse", club: "PSG", from: 1995, to: 1997, trophies: [] },
  { name: "Vahid Halilhodžić", club: "PSG", from: 1998, to: 2004, trophies: [[2003,"FA"]] },
  { name: "Antoine Kombouaré", club: "PSG", from: 2009, to: 2024, trophies: [[2009,"FA"],[2021,"FA"]] },
  { name: "Claude Puel", club: "Lyon", from: 2008, to: 2010, trophies: [] },
  { name: "Rémi Garde", club: "Lyon", from: 2011, to: 2013, trophies: [[2011,"FA"]] },
  { name: "Francis Gillot", club: "Bordeaux", from: 2005, to: 2013, trophies: [[2012,"FA"]] },
  { name: "Philippe Montanier", club: "Rennes", from: 2013, to: 2022, trophies: [[2022,"FA"]] },
  { name: "Julien Stéphan", club: "Rennes", from: 2018, to: 2024, trophies: [[2018,"FA"]] },
  { name: "Bruno Génésio", club: "Lyon", from: 2015, to: 2024, trophies: [] },
  { name: "Hubert Fournier", club: "Lyon", from: 2014, to: 2015, trophies: [] },
  { name: "Frédéric Antonetti", club: "Nice", from: 2005, to: 2022, trophies: [] },
  { name: "Éric Roy", club: "Brest", from: 2022, to: 2025, trophies: [] },
  { name: "Franck Haise", club: "Lens", from: 2020, to: 2024, trophies: [] },
  { name: "Paulo Fonseca", club: "Lille", from: 2022, to: 2023, trophies: [] },
  { name: "Igor Tudor", club: "Marseille", from: 2022, to: 2022, trophies: [] },
  { name: "Jean-Louis Gasset", club: "Marseille", from: 2016, to: 2024, trophies: [] },
  { name: "Roberto De Zerbi", club: "Marseille", from: 2024, to: 2025, trophies: [] },
  { name: "Adi Hütter", club: "Monaco", from: 2023, to: 2025, trophies: [] },
  { name: "Will Still", club: "Reims", from: 2022, to: 2024, trophies: [] },
  { name: "Liam Rosenior", club: "Strasbourg", from: 2024, to: 2025, trophies: [] },
  { name: "Bruno Irles", club: "Troyes", from: 2021, to: 2022, trophies: [] },
  { name: "Michel Der Zakarian", club: "Montpellier", from: 2017, to: 2024, trophies: [] },
  { name: "Christian Gourcuff", club: "Lorient", from: 2003, to: 2019, trophies: [] },
  { name: "Rolland Courbis", club: "Montpellier", from: 1994, to: 2015, trophies: [] },
  { name: "Robert Nouzaret", club: "Montpellier", from: 1992, to: 1997, trophies: [] },
];

export const MANAGERS: Manager[] = [
  ...PL_MANAGERS.map((m) => ({ ...m, league: "PL" as const })),
  ...PL_90S.map((m) => ({ ...m, league: "PL" as const })),
  ...ES_MANAGERS.map((m) => ({ ...m, league: "ES" as const })),
  ...DE_MANAGERS.map((m) => ({ ...m, league: "DE" as const })),
  ...IT_MANAGERS.map((m) => ({ ...m, league: "IT" as const })),
  ...FR_MANAGERS.map((m) => ({ ...m, league: "FR" as const })),
];

export function managersFor(leagues: League[], season: number): Manager[] {
  // Packs without manager data (Championship, Eredivisie, ...) borrow the
  // big-five managers, so every league mix has a manager market.
  const managed = leagues.filter((l) => MANAGER_LEAGUES.includes(l));
  const use = managed.length === leagues.length ? managed : MANAGER_LEAGUES;
  return MANAGERS.filter(
    (m) => use.includes(m.league) && m.from <= season && season <= m.to,
  );
}

const LEAGUE_TROPHY_LABEL: Partial<Record<League, Partial<Record<TrophyType, string>>>> = {
  ES: { L: "La Liga title", FA: "Copa del Rey" },
  DE: { L: "Bundesliga title", FA: "DFB-Pokal" },
  IT: { L: "Scudetto", FA: "Coppa Italia" },
  FR: { L: "Ligue 1 title", FA: "Coupe de France" },
};

export function trophyLabel(type: TrophyType, league: League): string {
  return LEAGUE_TROPHY_LABEL[league]?.[type] ?? TROPHY_LABEL[type];
}

export const TROPHY_LABEL: Record<TrophyType, string> = {
  L: "League title",
  CL: "Champions League",
  FA: "FA Cup",
  EL: "Europa League",
  LC: "League Cup",
  EC: "Conference League",
};

/** Bonus as a fraction of the starting budget. */
export const TROPHY_BONUS: Record<TrophyType, number> = {
  L: 0.09, CL: 0.09, FA: 0.055, EL: 0.055, LC: 0.035, EC: 0.035,
};

const TROPHY_WEIGHT: Record<TrophyType, number> = {
  L: 3, CL: 3, FA: 2, EL: 2, LC: 1, EC: 1,
};

/** Yearly wage as a fraction of the starting budget, priced on the
 *  trophies the manager had already won before the span starts. */
const BIG_CLUBS = new Set([
  "Manchester United", "Arsenal", "Chelsea", "Liverpool", "Manchester City",
  "Tottenham Hotspur", "Real Madrid", "Barcelona", "Atlético Madrid",
  "Atletico Madrid", "Valencia", "Sevilla",
  "Bayern Munich", "Dortmund", "Leverkusen", "Leipzig",
  "Juventus", "Inter", "Milan", "Napoli", "Roma",
  "PSG", "Marseille", "Lyon", "Monaco",
]);

/** Wage as a share of the starting budget, per year. Priced off
 *  reputation across ALL leagues (a Champions League winner in
 *  Spain is not a cheap punt in England), the size of the club he
 *  is attached to, and with a much higher cap than the first
 *  version so serial winners actually cost serial-winner money. */
export function managerWageRate(m: Manager, spanStart: number): number {
  const rep = MANAGERS.filter((x) => x.name === m.name)
    .flatMap((x) => x.trophies)
    .filter(([season]) => season < spanStart)
    .reduce((sum, [, t]) => sum + TROPHY_WEIGHT[t], 0);
  const clubPremium = BIG_CLUBS.has(m.club) ? 0.009 : 0;
  // Floor is a modest punt; serial winners still climb toward the cap.
  return Math.min(0.072, 0.0062 + rep * 0.0046 + clubPremium);
}

export function priorTrophies(m: Manager, spanStart: number): number {
  return m.trophies.filter(([season]) => season < spanStart).length;
}
