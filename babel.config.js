module.exports = {
  presets: [
    ['@babel/preset-env', { targets: { chrome: '114' } }],
    ['@babel/preset-react', { runtime: 'automatic' }],
    '@babel/preset-typescript',
  ],
};
