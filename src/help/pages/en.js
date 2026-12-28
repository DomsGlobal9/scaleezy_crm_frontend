/**
 * "How it works" for every page, in English (the owner approved mockups/how-it-works.html, 16 Dec 2026). The other
 * languages (hi, te, ta, kn) have the same keys in the same order; index.js falls back to English for anything missing.
 *
 *   title  the panel's heading       lede  one line: what the page is for
 *   steps  three [bold, rest] pairs    good  things good to know: a string, or { only: 'boutique' | 'logistics' | 'inventory', text }
 *   who    a key of WHO below
 *
 * Page names stay as the menu shows them ("To do today"), in every language, so staff can find them.
 */
export const UI = {
  button: 'How it works',
  good: 'Good to know',
  who: 'Who can use it',
  close: 'Close',
  language: 'Language'
};

export const WHO = {
  all: 'Everyone who sees customers.',
  owner: 'The owner and admins.',
  onlyOwner: 'Only the owner.',
  sales: 'Sales staff and the owner.',
  messages: 'People allowed to send campaigns.',
  seeAllChangeOwner: 'Everyone who sees customers; the owner and admins make changes.',
  tryAllSaveOwner: 'Anyone who sees customers can try; the owner and admins save.'
};

export const PAGES = {
  sales: {
    title: 'How Shop floor works',
    lede: 'Your own screen: the customer in front of you comes first.',
    steps: [
      ["See who's in the shop", 'People who scanned the door QR, and visits you started here.'],
      ['Know them before hello', 'What they bought before, what they like, and any note from the team.'],
      ['Look after them', 'One tap starts serving them. Below: who to talk to today, and your week.']
    ],
    good: [
      'Someone who left: close the card with "Not here" or "Left the shop". You have 10 seconds to undo.',
      "You see your own visits; the owner sees everyone's."
    ],
    who: 'sales'
  },
  visit: {
    title: 'How serving a customer works',
    lede: 'One customer, from hello to what they picked.',
    steps: [
      ['Ask what they want', 'Note the occasion, colours and budget.'],
      ['Show them', '"Show them" fills the screen with the pieces in stock here, and nothing else. They swipe right to like and left for no, or tap "See all". "Undo" brings one back.'],
      ['Note how it went', 'Mark what they tried and liked, then Finish.']
    ],
    good: [
      'Find a piece by its photo or the number on its price tag.',
      'A bill at the counter ends the visit by itself.',
      '"Try on": they scan the QR and see the pieces on their own photo, on their own phone. What they try and love shows on your screen. You see it only if your shop has Try-On and the piece has a photo.',
      'What they liked is kept if the page is reloaded or you go back.'
    ],
    who: 'sales'
  },
  today: {
    title: 'How To do today works',
    lede: 'Who to talk to today, why, and what to say.',
    steps: [
      ['See who to talk to', 'One list in order: birthdays someone has to wish by hand, then promises and leads to follow up (late ones on top), then pieces they saved or asked about that are back in stock, then regulars not seen lately.'],
      ['Reach them', 'WhatsApp opens a short message in their language on this phone. Change it if you like, then send. Or Call.'],
      ['Mark it', "Done when it's handled. Later moves it to another day."]
    ],
    good: [
      'Nothing is sent until you press send on your phone.',
      'Birthday and anniversary wishes that go by themselves are one quiet line at the top. Someone is on the list only when their wish will not go by itself.',
      'A customer who buys within 14 days of a Done counts for you on This week.',
      { only: 'inventory', text: '"Switch app" opens Inventory without typing your password again. On a phone, open the menu: your other apps are at the top. On a tablet it is at the top of the page, on a computer under the logo. Signing out signs you out of both on this device.' }
    ],
    who: 'all'
  },
  week: {
    title: 'How This week works',
    lede: "What the team's follow-ups brought back.",
    steps: [
      ['Who came back', 'Customers who bought within 14 days of a follow-up someone marked Done.'],
      ['Credit by name', "Each person's results, in sentences."],
      ['This week or last', "Monday to Sunday, in your shop's own days."]
    ],
    good: ['Walk-ins come from the counter in Inventory, by themselves.', 'It also lists the week\'s birthdays and anniversaries, and whether each wish went.'],
    who: 'owner'
  },
  appointments: {
    title: 'How Appointments works',
    lede: "The boutique's diary.",
    steps: [
      ['See the day', 'Today in time order on a phone; the week, a column a day, on a laptop.'],
      ['Book or move', 'Book opens one short form; Move uses the same form.'],
      ['Mark "Came in"', 'One tap when they arrive. Past ones nobody marked are listed to tidy up.']
    ],
    good: [
      'The Boutique app books into this same diary.',
      'One WhatsApp reminder goes the evening before (6 to 9 pm). The owner switches it on or off on this page.'
    ],
    who: 'all'
  },
  leads: {
    title: 'How Leads and replies works',
    lede: 'People who asked about something, and customers who wrote back to the shop\'s WhatsApp.',
    steps: [
      ['They land here', "WhatsApp messages, and shop visits or door scans that ended without a bill, come by themselves. Add Instagram, calls or a friend's referral by hand."],
      ['Pick a view', 'Replies (unread ones first), waiting for a reply, follow up today, mine, not taken, or hot.'],
      ['Move it on', 'Reply and set the next follow-up. When it ends: Became a customer, or Not now. Spam? Press Remove; it can be put back.']
    ],
    good: [
      'A reply goes from the shop\'s WhatsApp number and stays on their record.',
      { only: 'boutique', text: 'Enquiries from the Boutique app land here too.' },
      { only: 'ezyLeads', text: 'Ezy, the AI helper, writes a reply for you to check. If it leaves words in [ ], fill them in. The customer\'s name, and in a first reply to an enquiry your shop\'s name, are already in it. It is sent only when you press Send.' }
    ],
    who: 'all'
  },
  owed: {
    title: 'How Money owed works',
    lede: 'Everyone who still has to pay the shop.',
    steps: [
      ['See who owes', 'The oldest is first, with the bill number the customer holds.'],
      ['Remind them', 'A pop-up shows the exact words first. Nothing goes until you say yes.'],
      ['Open the customer', 'See every bill, past reminders, or stop reminders for them.']
    ],
    good: [
      'A paid bill leaves this list by itself.',
      'The same person can be reminded again after 3 days.'
    ],
    who: 'all'
  },
  due: {
    title: 'How Due and ready works',
    lede: "The boutique's work, across every customer.",
    steps: [
      ['Start with overdue', 'The counts at the top are also the filters.'],
      ['Ready to collect', "Longest waiting first. The customer is told it's ready."],
      ['Open the work', 'Tap a line for the customer and the work.']
    ],
    good: [
      'The Boutique app keeps the work; CRM shows it.',
      { only: 'logistics', text: 'Parcels on their way have their own count.' }
    ],
    who: 'all'
  },
  counter: {
    title: 'How At the door works',
    lede: 'Who is in the store now.',
    steps: [
      ['Who scanned in', 'Everyone who scanned the door QR in the last two hours.'],
      ['Who is looking after them', 'Taken at the counter in Inventory; it shows here by itself.'],
      ['Open their story', 'Tap a known customer, or type a number.']
    ],
    good: ['This page only shows. Taking a customer happens at the counter.'],
    who: 'all'
  },
  doorqr: {
    title: 'How the door QR works',
    lede: "The standee for this store's door.",
    steps: [
      ['Print it', "Print this store's standee."],
      ['Stand it at the door', 'Customers scan it and WhatsApp opens with "I\'m at the shop".'],
      ['They show up', 'They appear At the door and on Shop floor at once.']
    ],
    good: ["Each store has its own QR. Don't swap them between stores."],
    who: 'owner'
  },
  customers: {
    title: 'How All customers works',
    lede: 'Everyone your shop knows, from every module, as one person each.',
    steps: [
      ['Find anyone', 'Search by name, phone (written any way), customer code or email.'],
      ['Narrow it down', 'Filter by spend, last visit, group or "No phone number", and sort the list. The owner can download it.'],
      ['Open a customer', "Their page has what they bought, what they like, and what's next."]
    ],
    good: [
      'A filter you use often can be saved as a Saved list.',
      'A person added in Inventory or at the till shows here by themselves.',
      { only: 'boutique', text: 'So does a person added in the Boutique app.' },
      { only: 'ezySearch', text: 'You can also type who you are looking for, like "silk buyers who have not come for 3 months", and press Ask Ezy. If it could not use one of your words, it tells you which.' },
      { only: 'ezyVoice', text: 'Or press the microphone and say it in Telugu, Hindi or English. Read the words first, change any that are wrong, then press "Find customers".' }
    ],
    who: 'all'
  },
  customer: {
    title: 'How a customer page works',
    lede: 'One customer: open it before you talk to them.',
    steps: [
      ['Who they are', "Name, phone, what they've spent, last visit, and what they agreed to receive. \"Edit details\" changes or adds any of it."],
      ['What they like', 'What they wear, their festivals and everything that happened, in tabs. Pieces they saved show beside them.'],
      ["What's next", 'Follow-ups and notes, beside the tabs (their own tab on a phone). Edit or delete the ones you wrote; the owner can change any.']
    ],
    good: [
      { only: 'summary', text: '"In short" says who they are; "What you can do" gives up to three next steps. Nothing is sent or added until you press.' },
      'Changes made in Inventory show here by themselves.',
      { only: 'boutique', text: "The Boutique app's work for them shows here too." },
      { only: 'ezyNotes', text: 'Write a note that names a day, like "call Friday", and Ezy suggests a follow-up under it. On a phone, the Note button is at the top.' }
    ],
    who: 'all'
  },
  duplicates: {
    title: 'How Duplicates works',
    lede: 'People who may be one person.',
    steps: [
      ['Compare', 'Side by side: what matches is quiet, what differs is marked.'],
      ['Decide', 'The same person: keep one and merge. Or: two different people.'],
      ['Undo if needed', 'Any merge can be undone from the Merged tab.']
    ],
    good: ['Merging never loses a bill or a note: everything moves to the one you keep.'],
    who: 'owner'
  },
  reviews: {
    title: 'How Reviews works',
    lede: 'What needs a reply.',
    steps: [
      ["See what's waiting", 'Reviews waiting for a reply, and private feedback still open.'],
      ['Open the customer', 'See their visit and what they bought.'],
      ['Reply or close it', 'Reply, or mark it handled.']
    ],
    good: [
      'Low ratings also wait on Rated 1 or 2, for a call.',
      { only: 'ezyReviews', text: 'Under a review that needs a reply, Ezy suggests one. It shows on the shop only after you save it.' }
    ],
    who: 'all'
  },
  ratedlow: {
    title: 'How Rated 1 or 2 works',
    lede: 'Customers to call and put things right.',
    steps: [
      ['Who is here', 'Customers whose latest rating was 1 or 2. Nobody adds or removes people.'],
      ['Call them', 'Listen and put it right.'],
      ['It updates itself', 'A better rating takes them off the list.']
    ],
    good: ['This is for calls, never a list to send messages to.'],
    who: 'all'
  },
  festivals: {
    title: 'How Festivals works',
    lede: 'Which festivals count, and their dates.',
    steps: [
      ['Choose the festivals', 'The ones your customers buy for. Yours is missing? The owner presses "Add a festival".'],
      ['Check the dates', 'Dasara, Diwali, Ugadi and Ramzan move with the moon. Their dates are built in, and the owner can correct one.'],
      ['See it on customers', 'A customer\'s page says "buys for Diwali".']
    ],
    good: ['This is knowledge for staff, never a list to call or message.'],
    who: 'seeAllChangeOwner'
  },
  groups: {
    title: 'How groups work',
    lede: 'VIP, Wholesale, Staff and your own groups.',
    steps: [
      ['Make a group', 'Add people by hand, or let them join by what they spend.'],
      ['Set its rules', 'For example: no offer messages, or no wishes.'],
      ['Offers just for them', "Inventory's till uses the group for prices and offers."]
    ],
    good: ["Groups are made here. Inventory shows them but can't change them."],
    who: 'all'
  },
  group: {
    title: 'How a group works',
    lede: "One group: who is in it, and its rules.",
    steps: [
      ['Who is in it', 'Add people or take them out.'],
      ['Its rules', 'Change what this group gets.'],
      ['Rename, merge or delete', 'Rename it, merge it into another group, or delete it.']
    ],
    good: ['If an offer still needs this group, the reason shows where you made the change.'],
    who: 'all'
  },
  lists: {
    title: 'How Lists works',
    lede: 'People you group by hand, and lists that fill themselves from what they do.',
    steps: [
      ['Pick by hand', 'Make a group, like VIP or Wholesale, and add people to it. Offers can be just for a group; the till shows it.'],
      ['Or let it fill itself', 'Start from a question, for example: "spent over ₹20,000 and not back in 60 days".'],
      ['Message them', 'Every list has "Message these people": a new campaign with that list already chosen.']
    ],
    good: ['A list that fills itself updates as customers change.'],
    who: 'tryAllSaveOwner'
  },
  list: {
    title: 'How a saved list works',
    lede: 'One saved list and the people in it today.',
    steps: [
      ['What it is', 'Its rules, as one sentence.'],
      ['Who is in it now', "Today's people, with what they spent."],
      ['Change or remove it', 'Owner and admins only.']
    ],
    good: ["Removing a list never touches anyone's record."],
    who: 'all'
  },
  listedit: {
    title: 'How making a saved list works',
    lede: 'Rules that read as one sentence.',
    steps: [
      ['Add rules', 'They read down the page as one sentence.'],
      ['See who meets them', 'The answer updates a moment after you stop typing.'],
      ['Save it', 'Owner and admins can save; anyone can try.']
    ],
    good: ['Trying rules out changes nothing until you save.'],
    who: 'tryAllSaveOwner'
  },
  campaigns: {
    title: 'How Campaigns works',
    lede: "WhatsApp from your shop's own number.",
    steps: [
      ['Check the three facts', 'WhatsApp linked, how many agreed to offers, and how many go a day.'],
      ['Your campaigns', "Drafts, ones going out, and sent, each with how it went."],
      ['Automatic messages', 'Birthday and anniversary wishes, in their own tab.']
    ],
    good: [
      'Offers go only to customers who agreed, at most 2 a week each.',
      'Messages go slowly on purpose, so WhatsApp never blocks your number.'
    ],
    who: 'messages'
  },
  campaignedit: {
    title: 'How writing a campaign works',
    lede: 'Who gets it, and what it says.',
    steps: [
      ['Who gets it', 'A saved list, a customer group, or everyone who agreed.'],
      ['What it says', 'Words, a picture and a link, with what the customer sees beside it.'],
      ['Save a draft', 'The box says how many will get it, and why the rest are left out.']
    ],
    good: [
      'Nothing is sent from here. You start it from its own page, after a test.',
      { only: 'ezyCampaigns', text: 'Say what it is about and press "Write it for me": Ezy writes the message and you change what you like.' }
    ],
    who: 'messages'
  },
  campaign: {
    title: 'How a campaign works',
    lede: 'One campaign, from test to what it brought.',
    steps: [
      ['Test, then start', 'Send yourself a test first.'],
      ['Watch it go', "Who got it, and why some didn't. Pause or stop any time."],
      ['See what it brought', 'Who came in and bought afterwards.']
    ],
    good: ['A stopped campaign sends nothing more; what was sent stays counted.'],
    who: 'messages'
  },
  ezy: {
    title: 'How Ezy works',
    lede: 'Ezy is the AI helper. It prepares, you decide.',
    steps: [
      ['Choose what it may do', 'The owner switches each one on or off here, or all at once.'],
      ['Ezy prepares', 'It reads new notes, messages and reviews, and writes first words. That takes up to a minute; nobody has to wait.'],
      ['You check and press', 'Use it, change it, or press "Not right". Nothing is sent, saved or changed until somebody presses.']
    ],
    good: [
      'It can be wrong. Read its words before you use them.',
      'It does not know your prices, stock or opening hours. It leaves [ ] for you to fill in.',
      'Everything is read on ScaleEzy\'s own server.',
      { only: 'ezyVoice', text: 'What staff say is turned into words on ScaleEzy\'s own server. The recording is not kept.' }
    ],
    who: 'all'
  },
  settings: {
    title: 'How Settings works',
    lede: 'How CRM works for your shop.',
    steps: [
      ['Set up the essentials', "Logo, WhatsApp linked, price ranges, your team. The ring shows what's left."],
      ['Choose your messages', 'Each automatic message is a choice: on or off, never a chore.'],
      ['One section at a time', 'Each section explains itself where you change it.']
    ],
    good: ["Only the owner sees Settings; the team doesn't."],
    who: 'onlyOwner'
  }
};
