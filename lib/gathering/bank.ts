// The question bank (from the team's list), shared by both stories: Marlowe Manor's three
// questions before the night and Trapped Below's crew file. Every answer is free text, so the games
// check them by matching answers to people: a crewmate's real answer among the crew's, or whose
// answer it is.
//
// The database keeps its own copy (private.tb_bank() and private.tb_ratings() in
// supabase/migrations/0001_the_gathering.sql) to check crew files: change both together.
export const BANK = [
  "What's always in your bag or pockets?",
  "What's your usual café order?",
  "What's the first thing you do when you get home?",
  "What's on your lock screen?",
  "What's a rule you break every single day?",
  "What's your go-to karaoke song?",
  "What food combo do you love that everyone hates?",
  "What have you rewatched the most?",
  "What would you order from Lord Fenwick's cook?",
  "What's the dumbest way you've hurt yourself?",
  "What's the weirdest thing you've ever eaten?",
  "What's the most impulsive thing you've bought?",
  "What's your most irrational fear?",
  "Which celebrity have you been told you look like?",
  "What job would you be weirdly good at?",
  "What could you teach this group in 10 minutes?",
  "What's your pettiest pet peeve?",
  "What useless thing are you weirdly good at?",
  "In a zombie apocalypse, what's your role?",
  "What would your autobiography be called?",
  "What gift would you bring to Lord Fenwick's birthday?",
  "What's your party trick?",
];
// Questions that only make sense at Marlowe Manor.
export const MANOR_ONLY = [BANK[8], BANK[20]];
// Trapped Below's crew file draws from the rest.
export const SUB_BANK = BANK.filter((q) => !MANOR_ONLY.includes(q));

// Ratings, 1 to 10: the crew file's last question is one of these. The sonar room plays a
// crewmate's rating as pulses to count.
export const RATINGS = [
  "How spicy do you like your food?",
  "How much of a morning person are you?",
  "How competitive are you?",
  "How good are you at keeping secrets?",
  "How messy is your room right now?",
  "How brave are you in the dark?",
  "How good a singer do you think you are?",
  "How likely are you to cry at a film?",
];

// A few words for each question, for the evidence board's columns and the crew files at the end.
const LABELS: Record<string, string> = {
  [BANK[0]]: "In their bag",
  [BANK[1]]: "Café order",
  [BANK[2]]: "First thing home",
  [BANK[3]]: "Lock screen",
  [BANK[4]]: "Rule they break",
  [BANK[5]]: "Karaoke song",
  [BANK[6]]: "Food combo",
  [BANK[7]]: "Rewatched most",
  [BANK[8]]: "From the cook",
  [BANK[9]]: "Dumbest injury",
  [BANK[10]]: "Weirdest food",
  [BANK[11]]: "Impulse buy",
  [BANK[12]]: "Irrational fear",
  [BANK[13]]: "Lookalike",
  [BANK[14]]: "Secret talent job",
  [BANK[15]]: "Could teach",
  [BANK[16]]: "Pet peeve",
  [BANK[17]]: "Useless skill",
  [BANK[18]]: "Zombie role",
  [BANK[19]]: "Autobiography",
  [BANK[20]]: "Birthday gift",
  [BANK[21]]: "Party trick",
  [RATINGS[0]]: "Spice, 1–10",
  [RATINGS[1]]: "Morning person, 1–10",
  [RATINGS[2]]: "Competitive, 1–10",
  [RATINGS[3]]: "Keeps secrets, 1–10",
  [RATINGS[4]]: "Messy room, 1–10",
  [RATINGS[5]]: "Brave in the dark, 1–10",
  [RATINGS[6]]: "Singer, 1–10",
  [RATINGS[7]]: "Cries at films, 1–10",
};
export const label = (q: string | null | undefined) => (q ? (LABELS[q] ?? q.replace(/\?$/, "")) : "");
