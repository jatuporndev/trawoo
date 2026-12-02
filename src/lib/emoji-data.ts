// Curated, travel-first emoji set. Each entry: "emoji keyword keyword …"

export interface EmojiCategory {
  id: string;
  label: string;
  icon: string;
  items: { e: string; k: string }[];
}

const raw: { id: string; label: string; icon: string; list: string[] }[] = [
  {
    id: "travel",
    label: "Trips",
    icon: "✈️",
    list: [
      "✈️ plane flight airplane travel fly", "🛫 departure takeoff flight", "🛬 arrival landing flight",
      "🧳 luggage suitcase bag packing", "🗺️ map world travel", "🧭 compass explore direction",
      "🌍 globe europe africa world", "🌎 globe americas world", "🌏 globe asia australia world",
      "🏝️ island beach tropical", "🏖️ beach umbrella sand vacation", "🏔️ snow mountain alps",
      "⛰️ mountain hike", "🌋 volcano", "🗻 fuji mountain japan", "🏕️ camping tent outdoors",
      "⛺ tent camping", "🏜️ desert", "🏞️ national park nature", "🌅 sunrise sunset",
      "🌄 sunrise mountains", "🌇 sunset city", "🌃 night city stars", "🌉 bridge night",
      "🗽 statue liberty new york usa", "🗼 tokyo tower japan", "🗿 moai easter island",
      "🏰 castle europe", "🏯 japanese castle", "🕌 mosque", "⛩️ shrine japan torii",
      "🛕 temple hindu", "⛪ church", "🕍 synagogue", "🏛️ classical museum greece rome",
      "🎡 ferris wheel fair", "🎢 roller coaster theme park", "🎠 carousel", "⛲ fountain",
      "🚂 train locomotive rail", "🚄 bullet train shinkansen fast", "🚆 train rail",
      "🚇 metro subway underground", "🚊 tram", "🚌 bus", "🚐 van minibus", "🚗 car road trip drive",
      "🚙 suv road trip", "🏎️ race car", "🏍️ motorcycle", "🛵 scooter vespa", "🚲 bicycle bike cycling",
      "🛴 kick scooter", "🚢 ship cruise", "⛴️ ferry boat", "🛳️ cruise ship", "⛵ sailboat sailing",
      "🚤 speedboat", "🛶 canoe kayak", "🚁 helicopter", "🚀 rocket space", "🛸 ufo",
      "🚠 cable car gondola mountain", "🚡 aerial tramway", "🛤️ railway track", "🛣️ highway road",
      "⛽ fuel gas station", "🏨 hotel stay", "🏩 love hotel", "🏠 home house", "🏡 house garden cottage",
      "🏢 office building city", "🏙️ cityscape skyline", "🌆 city dusk", "🎑 moon viewing",
      "🎆 fireworks new year", "🎇 sparkler", "🌌 milky way stars", "🎫 ticket", "🎟️ admission tickets",
      "🛂 passport control", "🛃 customs", "🛄 baggage claim", "🪪 id card passport",
    ],
  },
  {
    id: "nature",
    label: "Nature",
    icon: "🌴",
    list: [
      "🌴 palm tree tropical", "🌵 cactus desert", "🌲 evergreen forest", "🌳 tree park",
      "🍁 maple leaf autumn canada", "🍂 fallen leaves autumn fall", "🌸 cherry blossom sakura spring japan",
      "🌺 hibiscus flower hawaii", "🌻 sunflower", "🌷 tulip netherlands", "🌹 rose", "🪷 lotus",
      "💐 bouquet flowers", "🍀 clover luck ireland", "🌿 herb green", "🍄 mushroom",
      "🌊 wave ocean sea surf", "💧 water drop", "❄️ snowflake winter ski", "☃️ snowman winter",
      "⛄ snowman", "🔥 fire hot", "🌈 rainbow", "☀️ sun sunny summer", "🌤️ sun clouds",
      "⛅ partly cloudy", "🌧️ rain", "⛈️ storm", "🌙 moon night", "⭐ star", "🌟 glowing star",
      "✨ sparkles magic", "☁️ cloud", "🌪️ tornado", "🐚 shell beach", "🪸 coral reef diving",
      "🐠 tropical fish diving snorkel", "🐬 dolphin", "🐳 whale", "🦈 shark", "🐢 turtle",
      "🦀 crab", "🦞 lobster", "🐙 octopus", "🦩 flamingo", "🦜 parrot", "🐧 penguin antarctica",
      "🦘 kangaroo australia", "🐨 koala australia", "🐼 panda china", "🦁 lion safari africa",
      "🐘 elephant safari thailand", "🦒 giraffe safari", "🦓 zebra safari", "🐪 camel desert",
      "🐫 camel desert", "🦙 llama peru", "🐻 bear", "🐻‍❄️ polar bear arctic", "🦊 fox", "🐒 monkey",
      "🐶 dog", "🐱 cat", "🐴 horse riding", "🦋 butterfly", "🐝 bee",
    ],
  },
  {
    id: "food",
    label: "Food",
    icon: "🍜",
    list: [
      "🍜 ramen noodles soup", "🍣 sushi japan", "🍱 bento", "🍙 onigiri rice ball", "🍤 tempura shrimp",
      "🥟 dumpling dim sum", "🥢 chopsticks", "🍚 rice", "🍛 curry", "🍲 hot pot stew", "🥘 paella pan",
      "🍝 pasta spaghetti italy", "🍕 pizza italy", "🥐 croissant france bakery", "🥖 baguette france",
      "🥨 pretzel germany", "🧀 cheese", "🥯 bagel", "🥞 pancakes brunch", "🧇 waffle belgium",
      "🍳 breakfast egg", "🥓 bacon", "🍔 burger", "🍟 fries", "🌭 hot dog", "🌮 taco mexico",
      "🌯 burrito", "🥙 kebab pita", "🧆 falafel", "🥗 salad", "🍖 meat bbq", "🍗 chicken",
      "🥩 steak", "🦪 oyster", "🍦 ice cream soft serve", "🍨 gelato ice cream", "🍧 shaved ice",
      "🍩 donut", "🍪 cookie", "🎂 birthday cake", "🍰 cake dessert", "🧁 cupcake", "🥧 pie",
      "🍫 chocolate", "🍬 candy", "🍡 dango", "🥮 mooncake", "🍓 strawberry", "🍒 cherries",
      "🍑 peach", "🥭 mango", "🍍 pineapple", "🥥 coconut tropical", "🍉 watermelon summer",
      "🍋 lemon", "🍊 orange", "🍇 grapes wine", "🍎 apple", "🥑 avocado", "🌶️ chili spicy",
      "☕ coffee cafe", "🍵 tea matcha", "🧋 bubble tea boba", "🍷 wine", "🍾 champagne celebrate",
      "🍸 cocktail martini", "🍹 tropical drink", "🍺 beer", "🍻 cheers beers", "🥂 toast celebrate",
      "🥃 whisky", "🍶 sake", "🧃 juice", "🥤 soda drink",
    ],
  },
  {
    id: "activity",
    label: "Fun",
    icon: "🎉",
    list: [
      "🎉 party celebrate", "🎊 confetti", "🥳 party face celebrate", "🎈 balloon", "🎁 gift present",
      "🎵 music", "🎶 music notes", "🎤 karaoke microphone", "🎧 headphones", "🎸 guitar concert",
      "🎹 piano", "🥁 drum", "🎷 saxophone jazz", "🎺 trumpet", "🪩 disco ball club dance",
      "💃 dance dancing", "🕺 dancing man", "🎭 theater arts", "🎨 art painting museum", "🖼️ painting gallery",
      "🎬 movie film", "🎮 video game", "🎲 dice game", "🎯 target", "🎳 bowling", "🎰 casino slot",
      "🏄 surfing surf", "🏊 swimming", "🤿 diving snorkel", "🚣 rowing", "🧗 climbing",
      "🥾 hiking boot hike trek", "🎿 ski skiing", "🏂 snowboard", "⛸️ ice skating", "🛹 skateboard",
      "🚴 cycling bike", "🏃 running run", "🧘 yoga wellness", "🧖 spa sauna", "♨️ hot springs onsen",
      "⚽ soccer football", "🏀 basketball", "🏈 american football", "⚾ baseball", "🎾 tennis",
      "🏐 volleyball beach", "⛳ golf", "🎣 fishing", "🪂 parachute skydive", "🏆 trophy",
      "🥇 gold medal", "🛍️ shopping bags", "💍 ring wedding honeymoon", "💒 wedding chapel",
      "🎓 graduation", "📸 camera photo", "🎪 circus festival", "🎃 halloween", "🎄 christmas tree",
      "🎅 santa christmas", "🧨 firecracker lunar new year", "🏮 lantern", "🎏 carp streamer",
      "🎐 wind chime",
    ],
  },
  {
    id: "smileys",
    label: "Vibes",
    icon: "😎",
    list: [
      "😎 cool sunglasses", "🤩 star struck excited", "😍 heart eyes love", "🥰 love hearts", "😊 smile",
      "😄 happy grin", "😁 beaming", "🤗 hug", "😋 yum delicious", "🤤 drool hungry", "😴 sleep tired",
      "🤠 cowboy", "🤓 nerd", "😇 angel", "🫶 heart hands", "🙌 raised hands", "👏 clap",
      "✌️ peace", "🤙 call me hang loose", "👋 wave hello", "💪 strong", "👀 eyes",
      "❤️ heart love red", "🩷 pink heart", "🧡 orange heart", "💛 yellow heart", "💚 green heart",
      "💙 blue heart", "💜 purple heart", "🖤 black heart", "🤍 white heart", "💕 two hearts",
      "💖 sparkling heart", "💘 cupid", "💌 love letter", "💫 dizzy star", "💥 boom", "💯 hundred",
      "👯 besties friends", "👫 couple", "👨‍👩‍👧 family", "🧑‍🤝‍🧑 friends together",
    ],
  },
  {
    id: "objects",
    label: "Things",
    icon: "📍",
    list: [
      "📍 pin location place", "📌 pushpin", "🏁 finish flag", "🚩 flag", "🗓️ calendar",
      "⏰ alarm clock", "⌛ hourglass", "💰 money budget", "💸 money spending", "💳 card payment",
      "🧾 receipt", "📝 notes memo", "📚 books", "📖 book read", "✏️ pencil", "🔑 key",
      "🗝️ old key", "🔭 telescope stargazing", "🔦 flashlight", "🕯️ candle", "💡 idea",
      "📱 phone", "💻 laptop work remote", "🎒 backpack", "👜 handbag", "🕶️ sunglasses",
      "👒 hat sun", "🧢 cap", "👙 bikini swim", "🩱 swimsuit", "👘 kimono", "🧣 scarf winter",
      "🧤 gloves", "🧥 coat", "🥽 goggles", "⛱️ beach umbrella", "☂️ umbrella rain",
      "🪁 kite", "🧸 teddy bear", "🪴 plant", "🛏️ bed sleep", "🛁 bath", "🧴 sunscreen lotion",
      "💊 medicine", "🩹 bandage", "⚓ anchor port", "🔔 bell", "🎀 ribbon", "💎 gem diamond",
      "👑 crown", "🗞️ newspaper", "✉️ envelope", "📦 package",
    ],
  },
  {
    id: "flags",
    label: "Flags",
    icon: "🏳️",
    list: [
      "🇯🇵 japan", "🇰🇷 korea south", "🇨🇳 china", "🇹🇼 taiwan", "🇭🇰 hong kong", "🇹🇭 thailand",
      "🇻🇳 vietnam", "🇸🇬 singapore", "🇲🇾 malaysia", "🇮🇩 indonesia bali", "🇵🇭 philippines",
      "🇮🇳 india", "🇳🇵 nepal", "🇱🇰 sri lanka", "🇲🇻 maldives", "🇦🇪 uae dubai", "🇹🇷 turkey",
      "🇬🇷 greece", "🇮🇹 italy", "🇫🇷 france", "🇪🇸 spain", "🇵🇹 portugal", "🇬🇧 uk britain england",
      "🇮🇪 ireland", "🇩🇪 germany", "🇳🇱 netherlands", "🇧🇪 belgium", "🇨🇭 switzerland", "🇦🇹 austria",
      "🇨🇿 czech", "🇭🇺 hungary", "🇵🇱 poland", "🇭🇷 croatia", "🇩🇰 denmark", "🇸🇪 sweden",
      "🇳🇴 norway", "🇫🇮 finland", "🇮🇸 iceland", "🇺🇸 usa united states america", "🇨🇦 canada",
      "🇲🇽 mexico", "🇨🇺 cuba", "🇧🇷 brazil", "🇦🇷 argentina", "🇵🇪 peru", "🇨🇱 chile",
      "🇨🇴 colombia", "🇪🇬 egypt", "🇲🇦 morocco", "🇿🇦 south africa", "🇰🇪 kenya", "🇹🇿 tanzania",
      "🇦🇺 australia", "🇳🇿 new zealand", "🇫🇯 fiji", "🏳️‍🌈 rainbow pride", "🏴‍☠️ pirate",
    ],
  },
];

export const EMOJI_CATEGORIES: EmojiCategory[] = raw.map((c) => ({
  id: c.id,
  label: c.label,
  icon: c.icon,
  items: c.list.map((s) => {
    const i = s.indexOf(" ");
    return { e: s.slice(0, i), k: s.slice(i + 1) };
  }),
}));

export const ALL_EMOJIS = EMOJI_CATEGORIES.flatMap((c) => c.items);

export const TRIP_EMOJI_SUGGESTIONS = ["✈️", "🏝️", "🗻", "🍜", "🏔️", "🌸", "🗼", "🏕️", "🚗", "🥐", "🎡", "🌊"];

/** Suggest an emoji from a trip/place name. */
export function suggestEmoji(text: string): string | null {
  const words = text.toLowerCase().split(/[^a-z]+/).filter((w) => w.length > 2);
  if (!words.length) return null;
  for (const w of words) {
    const hit = ALL_EMOJIS.find((x) => x.k.split(" ").some((k) => k === w));
    if (hit) return hit.e;
  }
  for (const w of words) {
    const hit = ALL_EMOJIS.find((x) => x.k.split(" ").some((k) => k.startsWith(w) && w.length >= 4));
    if (hit) return hit.e;
  }
  return null;
}
