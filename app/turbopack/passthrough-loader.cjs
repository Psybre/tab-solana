// Returns the source unchanged. The rule using this loader only renames the module.
module.exports = function passthrough(source) {
  return source;
};
