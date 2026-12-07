// What you can buy in Dar Lbida (prices in MAD). `tags` complete errands; `mins` is time spent.
export const SHOPS = {
  mall: [
    { id: 'atlas', name: 'Atlas Mode', kind: 'Clothes', color: '#3b6ea5', items: [
      { id: 'shirt', name: 'Linen shirt', price: 249, tags: ['smart'], mins: 15 },
      { id: 'scarf', name: 'Silk scarf (gift-wrapped)', price: 160, tags: ['gift'], mins: 10 },
      { id: 'shoes', name: 'Leather shoes', price: 520, tags: ['smart'], mins: 20 } ] },
    { id: 'argan', name: 'Argan & Co', kind: 'Beauty · Gifts', color: '#c08a2e', items: [
      { id: 'argan-box', name: 'Argan oil gift box', price: 180, tags: ['gift'], mins: 10 },
      { id: 'perfume', name: 'Orange-blossom perfume', price: 340, tags: ['gift'], mins: 10 } ] },
    { id: 'market', name: 'Supermarché', kind: 'Groceries', color: '#2f8a4c', items: [
      { id: 'groceries', name: 'Weekly groceries', price: 95, tags: ['groceries'], mins: 20 },
      { id: 'fruit', name: 'Fresh fruit', price: 30, tags: [], mins: 5 },
      { id: 'tea', name: 'Green tea and fresh mint', price: 25, tags: [], mins: 5 } ] },
    { id: 'pharma', name: 'Pharmacie du Mall', kind: 'Pharmacy', color: '#1f8a4c', items: [
      { id: 'medicine', name: 'Hajj Abdellah’s prescription', price: 60, tags: ['medicine'], mins: 10 },
      { id: 'kit', name: 'First-aid kit for the car', price: 90, tags: [], mins: 5 } ] },
    { id: 'food', name: 'Food court', kind: 'Lunch', color: '#d8432f', items: [
      { id: 'tacos', name: 'Tacos and a mint lemonade', price: 45, tags: [], mins: 25 },
      { id: 'tagine', name: 'Chicken tagine', price: 70, tags: [], mins: 35 } ] },
  ],
  salon: [
    { id: 'chair', name: 'Salon Najat', kind: 'Hair salon', color: '#ff7eb6', items: [
      { id: 'cut', name: 'Haircut', price: 80, service: 'cut', mins: 30 },
      { id: 'beard', name: 'Beard trim and hot towel', price: 50, service: 'cut', mins: 20, who: 'm' },
      { id: 'brushing', name: 'Wash and blow-dry', price: 120, service: 'cut', mins: 40, who: 'f' } ] },
  ],
  market: [
    { id: 'checkout', name: 'Marché Express · checkout', kind: 'Supermarket', color: '#e8443a', items: [
      { id: 'groceries', name: 'Weekly groceries', price: 95, tags: ['groceries'], mins: 25 },
      { id: 'breakfast', name: 'Bread, eggs and amlou', price: 40, tags: ['groceries'], mins: 10 },
      { id: 'water', name: 'Six bottles of water', price: 24, tags: [], mins: 5 } ] },
    { id: 'shelves', name: 'Aisle', kind: 'Cereal · tins · drinks', color: '#e8a33a', items: [
      { id: 'cereal', name: 'Box of cereal', price: 35, tags: ['groceries'], mins: 5 },
      { id: 'tuna', name: 'Tins of tuna', price: 28, tags: ['groceries'], mins: 5 },
      { id: 'soda', name: 'Cold drinks', price: 18, tags: [], mins: 5 } ] },
  ],
  cafe: [
    { id: 'counter', name: 'Café La Corniche', kind: 'Café', color: '#ffb057', items: [
      { id: 'mint', name: 'Mint tea', price: 12, mins: 15 },
      { id: 'nousnous', name: 'Nous-nous coffee', price: 15, mins: 15 },
      { id: 'msemen', name: 'Msemen with honey', price: 10, mins: 10 },
      { id: 'reda', name: 'Sit down with Reda', price: 0, service: 'meet', mins: 30, needs: 'coffee' } ] },
  ],
};
