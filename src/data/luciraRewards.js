/**
 * Content for /pages/rewards (Lucira Rewards / loyalty program).
 *
 * Mirrors the Shopify "loyalty-page" theme template (luciraonline.myshopify.com
 * /pages/loyalty-1), which now 308s here. Edit copy, images and FAQs in this
 * file; images live on the Shopify Files CDN (Shopify admin > Content > Files).
 */

const CDN_FILES = "https://cdn.shopify.com/s/files/1/0739/8516/3482/files";
const cdn = (file) => `${CDN_FILES}/${file}`;

export const REWARDS_HERO = {
  title: "Lucira Rewards",
  text: "With every Lucira purchase, you're not just adding a piece of jewelry to your collection, you're capturing a moment. Collect Lucira Coins and unlock exclusive rewards, special offers, and little luxuries designed to celebrate your journey.",
  cta: "Join now to Earn",
  desktopImage: cdn("Loyalty-Desktop-Banner_1.jpg?v=1750941750"),
  mobileImage: cdn("Loyalty-Mobile-Banner_1.jpg?v=1750941750"),
};

export const HOW_IT_WORKS = {
  title: "How it Works",
  intro:
    "Your sparkle deserves something extra. With Lucira Rewards, every purchase brings you closer to exclusive benefits through our Lucira Coins program.",
  steps: [
    {
      title: "Step 1 : Sign up",
      icon: cdn("account_circle_40ad6df8-71df-443c-adf0-603a8f1796d5.svg?v=1750683483"),
      text: "Sign up for Lucira Rewards in seconds and get 500 coins instantly, no hidden steps. Use your coins toward your first purchase and start saving right away!",
    },
    {
      title: "Step 2 : Earn Lucira coins",
      icon: cdn("gift.svg?v=1750683771"),
      text: "Earn 5% back in Lucira Coins every time you shop with us. Plus, enjoy exclusive bonus rewards during special promotions and events.",
    },
    {
      title: "Step 3 : Redeem",
      icon: cdn("Redeem.svg?v=1750683772"),
      text: "Apply your Lucira Coins at checkout for instant savings. Whether it's a new ring or your favorite bracelet, enjoy more sparkle for less.",
    },
  ],
};

export const WAYS_TO_EARN = {
  title: "Ways to Earn",
  intro:
    "Unlock more sparkle with every interaction. From signing up to sharing the love, there are multiple ways to earn Lucira Coins and enjoy exclusive rewards.",
  items: [
    {
      title: "Signup Bonus",
      image: cdn("Rectangle_22226.jpg?v=1750848230"),
      text: "Join the Lucira Rewards program and get rewarded instantly, receive bonus Lucira Coins just for creating your account.",
    },
    {
      title: "Product Purchase",
      image: cdn("Rectangle_22226_1.jpg?v=1750848231"),
      text: "Earn Lucira Coins every time you shop. The more you treat yourself, the more rewards you collect with each order.",
    },
    {
      title: "Write a Review",
      image: cdn("Rectangle_22226_2.jpg?v=1750848231"),
      text: "Your words can guide others. Share a review of your recent Lucira purchase and enjoy exclusive rewards in the form of Lucira Coins.",
    },
    {
      title: "Refer & Earn",
      image: cdn("Rectangle_22226_3.jpg?v=1750848231"),
      text: "Love Lucira? Invite your friends to experience the same. When they shop using your referral link, both of you earn Lucira Coins.",
    },
  ],
};

export const REFERRAL = {
  title: "Referral Program",
  intro:
    "Let your sparkle inspire and earn while you do. Invite your friends to join Lucira and enjoy exclusive perks when they make their first purchase - you earn Lucira Coins and they get a discount. It's our way of saying thank you.",
  linkLabel: "Your Referral Link is Ready to Share with your friends",
  theyGet: {
    label: "They Get",
    value: "₹1,000 Off",
    sub: "on their 1st Order",
    image: cdn("They_Get_img_2.png?v=1751354604"),
  },
  youGet: {
    label: "You Get",
    value: "2,000",
    sub: "Lucira Coins",
    image: cdn("7d93784d-d99f-4716-8c45-779b911938f6_2.png?v=1751352893"),
  },
};

export const REWARDS_FAQ = {
  title: "FAQ's",
  intro:
    "Curious about Lucira Rewards? We've got you covered! Here's everything you need to know about earning, redeeming, and making the most of your Lucira Rewards.",
  items: [
    {
      question: "What is Lucira Rewards?",
      answer:
        "Lucira Rewards is our loyalty program designed to thank you for shopping with us. You earn Lucira Coins with every purchase, review, referral, and more, and redeem them for savings on future orders.",
    },
    {
      question: "How do I join Lucira Rewards?",
      answer:
        "It's easy! Just sign up for a Lucira account and you'll automatically be enrolled in our rewards program, no extra steps required.",
    },
    {
      question: "How do I earn Lucira Coins?",
      answer: "You can earn Lucira Coins in multiple ways:",
      list: ["By signing up", "Making purchases", "Referring friends"],
    },
    {
      question: "How do I redeem my Lucira Coins?",
      answer:
        "Customers must pay 95% of the total cart value, and any applicable discounts will be applied only to the remaining amount.",
    },
    {
      question: "Is there a limit to how many Lucira Coins I can earn?",
      answer:
        "There's no cap on how many coins you can collect. The more you shop, refer, and engage, the more you earn!",
    },
    {
      question: "How do referrals work?",
      answer:
        "Share your unique referral link with friends. When they make their first purchase using your link, both of you will receive Lucira Coins!",
    },
    {
      question: "I forgot to log in before placing my order. Can I still get Lucira Coins?",
      answer:
        "Yes! Just contact our support team with your order details, and we'll manually credit your Lucira Coins.",
    },
    {
      question: "Where can I check my Lucira Coins balance?",
      answer:
        'Log in to your Lucira account and go to the "Rewards" section. Your current balance and earning history will be displayed there.',
    },
  ],
};
