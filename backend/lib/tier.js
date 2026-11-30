const TIERS = [
  { name: 'Platin', min: 700 },
  { name: 'Altın', min: 300 },
  { name: 'Gümüş', min: 100 },
  { name: 'Bronz', min: 0 },
];

const tierFor = (points) => TIERS.find((t) => points >= t.min).name;

module.exports = { tierFor };
