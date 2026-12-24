/**
 * "How it works" inside Settings, in English (the owner, 16 Dec 2026: "also do settings how it works in all langs").
 * The other languages (hi, te, ta, kn) have the same keys, the same rows in the same order and the same {placeholders};
 * index.js shows a block in English whenever its translation is not whole.
 *
 * A block is a sentence (an opening line) or a list of [label, words] rows / [bold, rest] steps. A row may be
 * { only: 'flag', row: [...] }: shown only when that flag is on ('!flag' when it is off). {name} is filled in.
 * The customer's own WhatsApp message beside a block is what they really get, so it is not part of this.
 */
export const UI = {
  how: 'How it works',
  howSteps: 'How this works',
  whatsapp: 'What they get on WhatsApp',
  language: 'Language'
};

export const BLOCKS = {
  auto: "WhatsApp messages CRM sends by itself from your shop's number, at the right moment. Each stays off until you turn it on, and anyone who replies STOP gets nothing more.",
  feedback: [
    ['When', 'A day after a till bill.'],
    ['Who gets it', 'Customers who agreed to offers, once a visit. It does not count towards their weekly offers.'],
    ['What happens next', '4 or 5 stars: they are asked to tell others on Google, with your review link. 1 to 3 stars: it also becomes a follow-up for you in To do today.'],
    ['Good to know', "Everyone can leave a Google review: asking only happy customers is against Google's rules."],
    ['You decide', 'Your Google review link, below. It is needed to turn this on.']
  ],
  'review-ask': [
    ['When', 'The morning after an online order has all arrived.'],
    ['Who gets it', 'The customer who ordered, once per order. Not if they have already rated everything.'],
    ['What happens next', 'The link opens their order, where each item has "Rate this item". Ratings show in Reviews.'],
    ['From when', 'Orders that arrive after you turn it on.']
  ],
  arrivals: [
    ['When', 'New stock comes into your shop.'],
    ['Who gets it', 'First those who hearted that piece in the online shop, then those who wear that size and colour. Only customers who agreed to offers.'],
    ['How often', 'One a week at most for each customer, with the photo.'],
    ['Who never does', "Anyone who replied STOP, and anyone who already got this week's offers."]
  ],
  winback: [
    ['When', 'A customer with {bills} or more bills has not been in for {days} days.'],
    ['Good to know', 'Once each, until they come back. Only bills with a real date count.'],
    ['Who gets it', 'Only customers who agreed to offers.'],
    ['Who never does', "Anyone who replied STOP, and anyone who already had this week's offers."],
    ['Your staff see', "The offer and its code on the customer's page. They mark it given with the bill."],
    ['You decide', 'The offer, and how long the code works, below.']
  ],
  parcel: [
    ['When', 'The moment the courier\'s update reaches Inventory, between 10 am and 8 pm. An update at night waits for the morning, and is left out if a later step has already happened (no "out for delivery" after "delivered").'],
    ['Who gets it', 'The customer who ordered. It is about their own order, so it goes even if they did not agree to offers, and it never counts as an offer.'],
    ['Who never does', 'Anyone who replied STOP.'],
    ['Never sent', 'Packed, booked, a problem the courier is fixing, a new delivery time being arranged: you see these on the order; the customer is not messaged.'],
    ['From when', 'Steps that happen after you turn a step on.']
  ],
  bags: [
    ['When', '{hours} hour{hoursS} after their last change, if they have not ordered, between 10 am and 8 pm.'],
    ['Who gets it', 'Only shoppers who signed in with their WhatsApp code and ticked "Message me on WhatsApp about my bag". That tick is its own yes, for bag reminders only. It is not a yes to offers.'],
    ['Who never does', "Anyone who replied STOP, anyone who already ordered, a bag whose pieces are all sold out, or a shop that has stopped taking orders. Never more than the shop's weekly limit."],
    { only: 'again', row: ['How often', 'Once per bag. If they change the bag later, at most one more, {againDays} days after the first.'] },
    { only: '!again', row: ['How often', 'Once per bag.'] },
    ['Checked again', "Just before sending, CRM reads the bag fresh from Inventory: today's prices, what is still in stock, whether they ordered meanwhile."],
    ['A new shopper', 'Someone who has never bought becomes a customer here when they tick the box, so the reminder and a later order are on one page.'],
    ['Your staff see', '"Bag reminder on WhatsApp · 2 pieces" on the customer\'s page, and "Ordered after the bag reminder" when they buy.']
  ],
  kept: [
    ['When', 'The day before the collect-by day you set at the till, between 10 am and 8 pm.'],
    ['Who gets it', 'The customer the order is kept for. It is about their own order, so it goes even if they did not agree to offers, and it never counts as an offer.'],
    ['Who never does', 'Anyone who replied STOP, and anyone who already collected it. An order with no collect-by day gets no reminder.'],
    ['Checked again', 'Just before sending: collected meanwhile, or the day moved, and it is not sent.']
  ],
  email: [
    ['Who gets it', "Customers with an email and no WhatsApp number, or whose WhatsApp didn't go. Never both ways."],
    ['What never goes by email', 'Offers, wishes, new arrivals, win-back, bag reminders, picks and rating asks. They stay WhatsApp only.'],
    ['Who never does', 'Anyone who replied STOP on WhatsApp, pressed "Stop these emails", or whose email came back.'],
    ['How it looks', "Sent as {sentAs}, from ScaleEzy's email address. Replies come to the address below."]
  ],
  dues: [
    ['When', 'On the schedule below, counted from the bill.'],
    ['Who gets it', 'Customers with kept orders or "pay later" bills that are not fully paid.'],
    ['Who never does', 'Anyone who replied STOP. Never more than the schedule.'],
    ['Paying', 'Bills bought online get a pay link from your own Razorpay. Till bills are paid at the counter.'],
    ['Your staff', 'Can also press "Remind now" on a customer\'s page.']
  ],
  referral: [
    ['How', 'Each customer has a short code, like ANJALI-7K2, on their page. They share it with a friend.'],
    { only: 'boutique', row: ['When', 'A new customer says whose code brought them (at the counter, or on their page), and their first bill or boutique order comes in.'] },
    { only: '!boutique', row: ['When', 'A new customer says whose code brought them (at the counter, or on their page), and their first bill comes in.'] },
    ['What they get', "Both get the points you set below, in Inventory's points."],
    ['Rules', 'One friend counts once. Nobody can bring themselves, or someone on their own number.']
  ],
  levels: 'Reward customers who spend more: a level like Silver or Gold gives them more points on every bill.',
  'levels-steps': [
    ['Make a group with a spending rule', 'In Customer groups, for example "spent ₹25,000 in a year".'],
    { only: 'boutique', row: ['Customers join by themselves', 'Their bills in the shop and online, and boutique work, count. They leave if they stop spending.'] },
    { only: '!boutique', row: ['Customers join by themselves', 'Their bills in the shop and online count. They leave if they stop spending.'] },
    ['They earn more points', 'At the till and online. Staff see the level and its perk on their page.']
  ],
  prices: "The price bands your shop thinks in, so a customer's budget reads in your own words.",
  'prices-steps': [
    ['Set where your ranges change', 'For example ₹3,000, ₹8,000 and ₹20,000.'],
    ['CRM sorts every customer', 'By what they usually spend on one piece.'],
    ['Staff filter by budget', 'In All customers and Saved lists, with "Budget for one piece".']
  ],
  'team-steps': [
    ['Give access in Inventory', 'In Team members: one place for every ScaleEzy module.'],
    ['They sign in to CRM', 'With the same sign-in they use for Inventory.'],
    ['They see only what you allow', 'Their role decides what they can do in CRM, and in which stores.']
  ],
  'shop-steps': [
    ['Your logo and WhatsApp', 'Both are kept in Inventory, so every ScaleEzy module shows the same.'],
    ['Print a standee for each store', 'Each store gets its own QR code to put by the door.'],
    ['Customers scan it as they walk in', 'They appear on Shop floor under "In the shop now" in seconds, with their sizes and picks.']
  ],
  'changes-steps': [
    ['Off: Inventory looks after them', 'Staff change the offers answer, birthdays and deletes in Inventory, as today.'],
    ['On: they are changed here', "Staff change them on the customer's page in CRM."],
    ['Inventory shows them read only', 'With a link to CRM, so nobody changes them in two places.']
  ],
  'festivals-steps': [
    ['Tick your festivals', 'The ones your shop sells for, like Diwali or Sankranti.'],
    ['CRM notes who buys for them', "A bill in the weeks before a ticked festival counts as buying for it, on the customer's page."],
    ['Nothing is sent', 'Festivals never send a message on their own. You decide what to do with them.']
  ],
  'notes-steps': [
    ['Write notes as you do now', 'A note is saved at once. Nobody waits.'],
    ['A follow-up is suggested', 'When a new note names a day, like "call Friday", CRM suggests a follow-up under it, usually in under a minute. Telugu and Hindi notes work too.'],
    ['You decide', 'Add it, change it first, or say no. Nothing is added or sent on its own. Notes are read on ScaleEzy\'s own server.']
  ],
  'summary-steps': [
    ['Open a customer', 'The card is at the top of their page, under the name.'],
    ['Read it before you speak', 'What they buy, how often they come, and what they asked for. One tap shows the notes and bills it came from.'],
    ['Do the next thing', 'Up to three things, each with one button: add a follow-up, remind, or send picks. Nothing is sent or added until somebody presses.']
  ]
};
