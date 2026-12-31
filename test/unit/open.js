// only for the unit tests: core.js keeps the open city in a variable of its own
const setOpen = c => { CITY = c; if (c) markAreas(c); return CITY; };
