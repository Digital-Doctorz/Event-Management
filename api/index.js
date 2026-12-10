// Vercel serverless entry point: all /api/* requests are routed here by
// vercel.json and handled by the Express app exported from server.js.
module.exports = require('../server.js');
