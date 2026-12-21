# create-app

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Developers starting a VK Mini App or VK Game. They need a small, runnable project
they can understand, change and test both in a browser and inside VK.

## Game preset

The starter is a ten-second diamond clicker. The first tap starts the round,
returning from the background waits for a tap that also scores, and the final
score competes with a personal best. Store records in VK Storage inside VK and
locally during standalone development. A storage failure must not block play.

Use TypeScript, DOM and CSS without a game engine or React. Keep the example
small enough to replace the game independently of bridge setup and storage.
Support touch, pointer and keyboard input, reduced motion and small webviews.
