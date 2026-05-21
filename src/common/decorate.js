function decorateMethod(target, methodName, decorators) {
  const descriptor = Object.getOwnPropertyDescriptor(target, methodName);
  decorators.forEach((decorator) => decorator(target, methodName, descriptor));
}

module.exports = {
  decorateMethod
};
