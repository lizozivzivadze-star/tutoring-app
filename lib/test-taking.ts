// Fixed for every test right now — not a configurable per-test field
// (we deliberately left test duration out of the test editor). If a
// future template needs a different pace, this becomes a per-test
// value instead of a constant.
export const QUESTION_TIME_SECONDS = 30;

// რუკის ანალიზი (type2): ერთი საერთო დრო მთელ ტესტზე.
export const MAP_TIME_SECONDS = 15 * 60;

// პასუხის ვარიანტების ნიშნები (მაქსიმუმ 4 ვარიანტია)
export const OPTION_LETTERS = ["ა", "ბ", "გ", "დ"];

// გრიფის ტექსტი რუკის ანალიზის ინსტრუქციაზე: ერთი და იგივე ყველა რუკის ტესტზე
export const GRIF_TEXT =
  'ტესტი მომზადებულია განათლების სამინისტროს მიერ გრიფირებული სახელმძღვანელოს მიხედვით: X კლასი "ისტორია" I ნაწილი. გამომცემლობა "დიოგენე". გრიფი მიენიჭა 2022';
