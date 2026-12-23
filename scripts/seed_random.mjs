// Makes Math.random repeatable, so a check that fails can be run again with the
// same SEED and fail the same way. Loaded by scripts/check.mjs.
let a=(Number(process.env.SEED)||1)>>>0;Math.random=()=>{a=(a+0x6D2B79F5)|0;let t=Math.imul(a^(a>>>15),1|a);t=(t+Math.imul(t^(t>>>7),61|t))^t;return((t^(t>>>14))>>>0)/4294967296};
