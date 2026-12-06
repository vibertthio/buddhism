export function readSection(value, schema, location) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw Error('Missing ' + location + '.');
  const result = {};
  for (const [key, field] of Object.entries(schema)) {
    const item = Object.hasOwn(value, key) ? value[key] : field.fallback;
    const name = location + '.' + key;
    if (field.options) {
      if (typeof item !== 'string' || !Object.hasOwn(field.options, item))
        throw Error('Choose a supported value for ' + name + '.');
    } else if (field.boolean) {
      if (typeof item !== 'boolean') throw Error(name + ' must be true or false.');
    } else {
      if (
        !Number.isFinite(item) ||
        item < field.min ||
        item > field.max ||
        (field.step === 1 && !Number.isInteger(item))
      ) {
        throw Error(
          name +
            ' must be ' +
            (field.step === 1 ? 'an integer' : 'a number') +
            ' between ' +
            field.min +
            ' and ' +
            field.max +
            '.'
        );
      }
    }
    result[key] = item;
  }
  return result;
}
