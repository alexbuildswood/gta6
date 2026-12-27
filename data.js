// Reference lists. Ids are what saved progress is stored under, so never change one.

// Tip categories and their starter subcategories. Any other subcategory comes from the player's own tips.
const SUBS = {
  Robberies: ['Small banks', 'Large banks', 'Smash ’n’ grabs', 'Jewelry stores', 'Pawn shops', 'Payday loans', 'Stick ups', 'Gang operations'],
  Money: ['Fencing', 'Family Savings', 'Quick cash'],
  Cars: ['Stealing', 'Selling', 'Rare cars', 'Upgrades', 'Garages'],
  Weapons: ['Guns', 'Attachments', 'Unique weapons'],
  Missions: ['Main story', 'Side jobs', 'Timed jobs'],
  Collectibles: ['Cards', 'WAiNK scans', 'Flamingos', 'Magazines', 'Meditation spots', 'Underwater'],
  Police: ['Losing the cops', 'Staying unnoticed'],
  Secrets: ['Easter eggs', 'Hidden spots'],
  General: ['Controls', 'Phone', 'Settings'],
};
const CATS = Object.keys(SUBS);
const PTYPES = ['Store', 'Car', 'Stash', 'Collectible', 'Hideout', 'Job', 'Other'];

// What disappears when each chapter ends: gate = last mission before free roam closes.
// save = wording for the save reminder, where the usual one isn't enough.
// Later chapters than the player's own are never shown or named until they confirm moving on.
// Chapter 5 is left out on purpose: the player asked for no way to view it. The picker shows only what is listed here.
// items: [id, what to do, when]
const CHAPTERS = [
  { n: 1, gate: 'Tourist Trap', items: [
    ['a1', 'Put $5,000 in Family Savings and spend the rest. Loose cash gets wiped.', 'Before Tourist Trap'],
    ['a2', 'Do Shirley’s two jobs, the rum and the scooter.', 'Before Tourist Trap'],
    ['a3', 'Do Ring the Bell! with Cal for the Rusty Anchor T-shirt.', 'Some guides say it closes at Swamped'],
    ['a4', 'Meditate with Lucia on the balcony.', 'The morning after Down to Earth'],
    ['a5', 'Clock Out: pick Lucia up from work before 4 PM.', 'Before Swamped'],
    ['a6', 'Buy Lucia the $475 necklace at The Siren’s Chest. It matters again in Chapter 2.', 'After Feng Shui. It takes a few days to arrive'],
    ['a7', 'Take the H&L .38 out of Donnie’s trunk before you wreck the car.', 'During Don Gone'],
    ['a8', 'Grab Donnie’s sunglasses in his trailer.', 'During Don Gone'],
    ['a9', 'Grab the cash in the Kingfishers’ trailer.', 'During Gone Fishing'],
    ['a10', 'Talk to the couple on the yacht’s middle deck for Lucia’s sunglasses.', 'During Day Release'],
    ['a11', 'Sell what you have to Donnie. He stops buying.', 'Before Swamped'],
    ['a12', 'Read the magazines in Jason’s house. Guides disagree on whether copies turn up later.', 'Before Tourist Trap'],
  ] },
  { n: 2, gate: 'Checking Out', items: [
    ['b1', 'Visit Vicki at Delights.', 'Right after Girls’ Trip'],
    ['b2', 'Collect the cards and magazines at the Starlet Motel.', 'Before Checking Out'],
    ['b3', 'Get Wyman’s Dominator: rev the engine as Lucia while he fuels it in the motel lot.', 'Before Checking Out'],
    ['b4', 'Pay the motel bill as Lucia to get the necklace back, if you bought it in Chapter 1.', 'Before Checking Out. The price goes up'],
    ['b5', 'Register the cars you want to keep with Moses.', 'Before Checking Out'],
    ['b6', 'Do jobs with an hourglass icon when they show up. They expire as the story moves.', 'All chapter'],
    ['b7', 'Pick up the shotgun on the bed.', 'During Checking Out'],
  ] },
  { n: 3, gate: 'The Cartel Heist', items: [
    ['c1', 'Win Race Against Yago while its hourglass is on the map.', 'After Bumper to Bumper'],
    ['c2', 'Give Halifax the statue. If you already said no, call him back.', 'Dubious Provenance, before the heist'],
    ['c3', 'Photograph all five 1010 murals for a free Cheetah. The 1010 post in Snapmatic starts it.', 'After Dealer’s Choice, before the heist'],
    ['c4', 'Solve the laptop in the Bayside apartment for a free pink Growler.', 'Before you move out'],
    ['c5', 'Open the practice safe for Gil’s Kalinga .50.', 'During Safe Word'],
    ['c6', 'Take Boobie’s red bag off the table.', 'During Bricked Up'],
  ] },
  { n: 4, gate: 'Sunset', save: 'Sunset starts when you take the note at the Y Hotel front desk, after Valentina calls. Make a manual save in its own slot before you call her back, because missions can’t be replayed.', items: [
    ['d1', 'When Shayna calls, drive over right away as Lucia. It’s timed and doesn’t come back.', 'Starts near Hamlet, around Child’s Play or Lawyer Up'],
    ['d2', 'Do Bad Driver! It only shows up if Felipe bailed during The Cartel Heist.', 'After Party Hard, before Power Play'],
    ['d4', 'Choose what happens to Felipe. Sparing him gets you his ’80 Impaler, and killing him pays $20,000. Register the car or you can lose it.', 'During Bad Driver!'],
    ['d5', 'Do any couple hangouts you want. Jason and Lucia can’t be seen together for a while after this.', 'Before Making Gainz'],
    ['d6', 'Decide on Lucia’s injection. Taking it lets her muscle reach 5 of 5, and refusing caps it at 4.', 'During Making Gainz'],
    ['d7', 'Look behind the red door in Pilot Pete’s hangar for his KZ-59 rifle.', 'During Passing the Torch'],
    ['d3', 'Pick up Francisco’s LMG-6 off the ground.', 'During VCIA Takedown, before you run for the van'],
    ['d8', 'Sort out your money. Checking accounts freeze here, and one guide says to carry $20,000 or less each.', 'Before Sunset'],
  ] },
];

// The 35 lines behind 100%: [id, name, needed, total in the game (0 = not listed), % it is worth, kind]
const LINES = [
  ['Story and jobs', [
    ['story', 'Finish the main story', 1, 0, 50, 'check'],
    ['tasks', 'Optional tasks', 100, 0, 6],
    ['gang', 'Gang operations', 39, 39, 3],
    ['bank', 'Bank jobs', 22, 22, 2],
    ['payday', 'Payday loan jobs', 7, 7, 2],
    ['smash', 'Smash ’n’ grabs', 34, 35, 2],
    ['stick', 'Stick ups', 50, 91, 2],
    ['narc', 'Narcotics fenced', 100000, 0, 2, 'money'],
    ['jewel', 'Jewelry fenced', 100000, 0, 2, 'money'],
    ['bills', 'Marked bills fenced', 250000, 0, 2, 'money'],
    ['vault', 'Bank vaults', 8, 8, 2],
    ['vfence', 'Vehicles fenced', 200000, 0, 2, 'money'],
  ]],
  ['Exploring', [
    ['kenton', 'Kenton sets', 5, 7, 1],
    ['cards', 'Collectible card sets', 15, 18, 1],
    ['waink', 'WAiNK locations scanned', 100, 0, 1],
    ['under', 'Underwater discoveries', 33, 33, 1],
    ['mags', 'Magazines, books and comics', 30, 34, 1],
    ['medit', 'Meditation spots', 15, 18, 1],
    ['flam', 'Cocaine flamingos', 100, 125, 1],
    ['play', 'Unique playlists', 2, 2, 1],
    ['style', 'Styles discovered', 70, 79, 1],
  ]],
  ['Activities', [
    ['race', 'Unique races won', 30, 40, 1],
    ['rgold', 'Race challenge golds', 10, 13, 1],
    ['sgold', 'Shooting range golds', 42, 42, 1],
    ['arcade', 'Video games played', 4, 4, 1],
    ['pool', 'Pool opponents beaten', 5, 7, 1],
    ['golf', 'Mini golf locations', 2, 3, 1],
    ['hoops', 'Basketball hoops', 90, 100, 1],
    ['drone', 'Drone time trials', 42, 42, 1],
    ['stunt', 'Stunts', 300, 397, 1],
    ['chal', 'Challenges', 70, 80, 1],
    ['bret', 'Bret’s target decks', 15, 15, 1],
  ]],
  ['Discovery', [
    ['cars', 'Base model vehicles scanned', 200, 277, 1],
    ['guns', 'Standard weapons found', 50, 66, 1],
    ['anim', 'Animals studied', 100, 255, 1],
  ]],
];
