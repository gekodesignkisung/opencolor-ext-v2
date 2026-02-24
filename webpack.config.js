const path = require('path');
const HtmlWebpackPlugin = require('html-webpack-plugin');
const CopyWebpackPlugin = require('copy-webpack-plugin');
const MiniCssExtractPlugin = require('mini-css-extract-plugin');

module.exports = (env, argv) => ({
  // production: separate .map files / development: inline source map (no eval → CSP safe)
  devtool: argv.mode === 'production' ? 'source-map' : 'inline-source-map',
  entry: {
    background: './src/background/index.ts',
    content: './src/content/index.ts',
    sidepanel: './src/sidepanel/index.tsx',
  },
  output: {
    path: path.resolve(__dirname, 'dist'),
    filename: '[name].js',
    clean: true,
  },
  module: {
    rules: [
      {
        test: /\.(ts|tsx)$/,
        use: 'babel-loader',
        exclude: /node_modules/,
      },
      {
        test: /\.css$/,
        use: [MiniCssExtractPlugin.loader, 'css-loader', 'postcss-loader'],
      },
    ],
  },
  resolve: {
    extensions: ['.ts', '.tsx', '.js'],
  },
  plugins: [
    new HtmlWebpackPlugin({
      template: './src/sidepanel/index.html',
      filename: 'sidepanel.html',
      chunks: ['sidepanel'],
    }),
    new MiniCssExtractPlugin({
      filename: '[name].css',
    }),
    new CopyWebpackPlugin({
      patterns: [
        { from: 'manifest.json', to: 'manifest.json' },
        { from: 'public/icons', to: 'icons' },
        { from: 'public/logo-opencolor.svg',  to: 'logo-opencolor.svg' },
        { from: 'public/icon-scan.svg',        to: 'icon-scan.svg' },
        { from: 'public/icon-picker.svg',      to: 'icon-picker.svg' },
        { from: 'public/icon-picker-ok.svg',    to: 'icon-picker-ok.svg' },
        { from: 'public/icon-picker-cancel.svg', to: 'icon-picker-cancel.svg' },
        { from: 'public/Icon-bullet-dn.svg',   to: 'icon-bullet-dn.svg' },
        { from: 'public/icon-lightmode-off.svg', to: 'icon-lightmode-off.svg' },
        { from: 'public/icon-lightmode-on.svg',  to: 'icon-lightmode-on.svg' },
        { from: 'public/icon-darkmode-off.svg',  to: 'icon-darkmode-off.svg' },
        { from: 'public/icon-darkmode-on.svg',   to: 'icon-darkmode-on.svg' },
        { from: 'public/icon-reset.svg',             to: 'icon-reset.svg' },
        { from: 'public/icon-download.svg',          to: 'icon-download.svg' },
      ],
    }),
  ],
});
