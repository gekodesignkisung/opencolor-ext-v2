const path = require('path');
const HtmlWebpackPlugin = require('html-webpack-plugin');
const CopyWebpackPlugin = require('copy-webpack-plugin');
const MiniCssExtractPlugin = require('mini-css-extract-plugin');
const webpack = require('webpack');
const dotenv = require('dotenv');

const dotenvVars = dotenv.config().parsed || {};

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
    new webpack.DefinePlugin({
      'process.env': JSON.stringify({
        GEMINI_API_KEY: dotenvVars.GEMINI_API_KEY || '',
        NODE_ENV: 'production',
      }),
      '__GEMINI_API_KEY__': JSON.stringify(dotenvVars.GEMINI_API_KEY || ''),
    }),
    new CopyWebpackPlugin({
      patterns: [
        { from: 'manifest.json', to: 'manifest.json' },
        { from: 'public/icons', to: 'icons' },
        { from: 'public/logo-opencolor.svg',  to: 'logo-opencolor.svg' },
        { from: 'public/icon-scan.svg',        to: 'icon-scan.svg' },
        { from: 'public/icon-picker-off.svg',   to: 'icon-picker-off.svg' },
        { from: 'public/icon-picker-on.svg',    to: 'icon-picker-on.svg' },
        { from: 'public/icon-picker-ok.svg',    to: 'icon-picker-ok.svg' },
        { from: 'public/icon-picker-cancel.svg', to: 'icon-picker-cancel.svg' },
        { from: 'public/Icon-bullet-dn.svg',   to: 'icon-bullet-dn.svg' },
        { from: 'public/icon-lightmode.svg',     to: 'icon-lightmode.svg' },
        { from: 'public/icon-darkmode.svg',       to: 'icon-darkmode.svg' },
        { from: 'public/icon-reset.svg',             to: 'icon-reset.svg' },
        { from: 'public/icon-download.svg',          to: 'icon-download.svg' },
        { from: 'public/icon-export.svg',            to: 'icon-export.svg' },
      ],
    }),
  ],
});
