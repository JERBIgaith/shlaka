// macOS player. Runs on the osascript that every Mac has, so there's nothing to install.
ObjC.import('Cocoa');
ObjC.import('QuartzCore');

function run(argv) {
  const text = $.NSString.stringWithContentsOfFileEncodingError($(argv[0]), $.NSUTF8StringEncoding, null);
  const spec = JSON.parse(ObjC.unwrap(text));

  const app = $.NSApplication.sharedApplication;
  app.setActivationPolicy($.NSApplicationActivationPolicyAccessory); // no Dock icon, no focus

  let sound = null;
  if (spec.sound) sound = $.NSSound.alloc.initWithContentsOfFileByReference($(spec.sound), true);

  if (!spec.show) {
    if (sound) { sound.play; $.NSThread.sleepForTimeInterval(1.1); }
    return;
  }

  // The screen with the mouse on it.
  const mouse = $.NSEvent.mouseLocation;
  const screens = $.NSScreen.screens;
  let screen = $.NSScreen.mainScreen;
  for (let i = 0; i < screens.count; i++) {
    const s = screens.objectAtIndex(i);
    const r = s.frame;
    if (mouse.x >= r.origin.x && mouse.x < r.origin.x + r.size.width && mouse.y >= r.origin.y && mouse.y < r.origin.y + r.size.height) screen = s;
  }
  const area = screen.frame;
  const W = area.size.width;
  const H = area.size.height;

  const win = $.NSWindow.alloc.initWithContentRectStyleMaskBackingDefer(area, $.NSWindowStyleMaskBorderless, $.NSBackingStoreBuffered, false);
  win.setOpaque(false);
  win.setBackgroundColor($.NSColor.clearColor);
  win.setHasShadow(false);
  win.setIgnoresMouseEvents(true); // clicks go straight through
  win.setLevel($.NSScreenSaverWindowLevel || 1000);
  win.setCollectionBehavior($.NSWindowCollectionBehaviorCanJoinAllSpaces | $.NSWindowCollectionBehaviorStationary | $.NSWindowCollectionBehaviorFullScreenAuxiliary);
  const view = win.contentView;
  view.setWantsLayer(true);

  // Core Animation plays the frames, so it stays smooth however slow this script is.
  [spec.burst, spec.object].forEach((sprite) => {
    const image = $.NSImage.alloc.initWithContentsOfFile($(sprite.png));
    const side = sprite.size * H;
    const layer = $.CALayer.layer;
    layer.setFrame($.NSMakeRect(-side, -side, side, side));
    layer.setContentsGravity($('resizeAspect'));
    layer.setContents(image);
    layer.setOpacity(0);
    view.layer.addSublayer(layer);

    const tracks = {
      'position.x': sprite.frames.map((f) => f[0] * W),
      'position.y': sprite.frames.map((f) => (1 - f[1]) * H), // macOS counts up from the bottom
      'transform.rotation.z': sprite.frames.map((f) => -f[2] * Math.PI / 180),
      'transform.scale': sprite.frames.map((f) => f[3]),
      opacity: sprite.frames.map((f) => f[4]),
    };
    Object.keys(tracks).forEach((key) => {
      const move = $.CAKeyframeAnimation.animationWithKeyPath($(key));
      move.setValues($(tracks[key]));
      move.setCalculationMode($('linear'));
      move.setDuration(spec.seconds);
      move.setFillMode($('forwards'));
      move.setRemovedOnCompletion(false);
      layer.addAnimationForKey(move, $(key));
    });
  });

  win.orderFrontRegardless;
  $.CATransaction.flush;
  if (sound) sound.play;
  $.NSRunLoop.currentRunLoop.runUntilDate($.NSDate.dateWithTimeIntervalSinceNow(spec.seconds + 0.12));
  win.orderOut(null);
}
