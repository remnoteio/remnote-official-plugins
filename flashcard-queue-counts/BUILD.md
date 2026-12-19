# Building Flashcard Queue Counts

Run these commands from this directory with Node.js 22 and npm. The published SDK does not yet include this API. For now, use the plugin SDK source directory from a compatible RemNote checkout. It must contain `index.ts` and support both `queue.getRemainingCardCounts()` and `WidgetLocation.FlashcardBelowAnswerButtons`. Only the SDK source is needed. A checkout of the public plugins repository alone is insufficient until a compatible SDK is available.

```sh
npm ci
npm run build -- --sdk /path/to/sdk/src
```

Serve `dist/` with CORS enabled for a local installation. Check that three new FSRS cards show 3 New, 0 Learning and 0 Review. Reveal the first card and grade it Forgot. The next card should show 2 New, 1 Learning and 0 Review. Check the placement on desktop and phone, and check that turning off card counts hides the widget.

## Marketplace release

Wait for a production RemNote release with both features. Confirm the first compatible JavaScript version from the release and test a normal install on that version. The beta numbered 1.30.22 predates the changes. Do not infer compatibility from the version number alone.

```sh
npm run package -- --sdk /path/to/sdk/src --min-version X.Y.Z
```

Replace `X.Y.Z` with the confirmed first compatible host version. The command rebuilds the plugin and writes `minimumRemNoteVersion` into the packaged manifest. The plugin’s own version is independent.

After this directory is on the public main branch, verify the source link and submit `PluginZip.zip` through **Plugins → Build → Upload Plugin** from a RemNote team account. Verify the marketplace install before announcing availability.
