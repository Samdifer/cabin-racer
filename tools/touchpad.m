// WebKit's standard gamepad ends at Home. macOS also exposes the touchpad click.
#import <Foundation/Foundation.h>
#import <GameController/GameController.h>

static GCControllerButtonInput *touchpad(GCController *controller) {
    GCExtendedGamepad *pad = controller.extendedGamepad;
    if ([pad isKindOfClass:GCDualSenseGamepad.class]) return ((GCDualSenseGamepad *)pad).touchpadButton;
    if ([pad isKindOfClass:GCDualShockGamepad.class]) return ((GCDualShockGamepad *)pad).touchpadButton;
    return nil;
}

static void watch(GCController *controller) {
    GCControllerButtonInput *pad = touchpad(controller);
    if (!pad || pad.pressedChangedHandler) return;  // A controller found at launch is also announced: keep its token.
    NSString *token = NSUUID.UUID.UUIDString;
    __weak GCController *owner = controller;
    pad.pressedChangedHandler = ^(GCControllerButtonInput *button, float value, BOOL pressed) {
        if (!pressed) return;
        GCController *source = owner;
        NSArray<GCController *> *pads = GCController.controllers;
        if (!source || ![pads containsObject:source]) return;
        BOOL linking = source.extendedGamepad.leftThumbstickButton.pressed;
        if (linking) {
            for (GCController *other in pads)
                if (other != source && other.extendedGamepad.leftThumbstickButton.pressed) return;
        }
        printf("id: %s.%d%s\ndata: map\n\n", token.UTF8String, linking ? 1 : 0, pads.count > 1 ? ".multi" : "");
    };
}

int main(int argc, char **argv) {
    @autoreleasepool {
        setbuf(stdout, NULL);
        GCController.shouldMonitorBackgroundEvents = YES;
        if (argc == 2 && !strcmp(argv[1], "--check")) {
            (void)GCController.controllers;
            [NSRunLoop.currentRunLoop runUntilDate:[NSDate dateWithTimeIntervalSinceNow:2]];
            printf("%lu controllers\n", (unsigned long)GCController.controllers.count);
            for (GCController *pad in GCController.controllers)
                printf("%s: %s\n", pad.productCategory.UTF8String, touchpad(pad) ? "touchpad available" : "standard controls");
            return 0;
        }
        [NSNotificationCenter.defaultCenter addObserverForName:GCControllerDidConnectNotification object:nil queue:NSOperationQueue.mainQueue usingBlock:^(NSNotification *note) {
            watch(note.object);
        }];
        for (GCController *pad in GCController.controllers) watch(pad);
        puts(": connected\n");
        [NSTimer scheduledTimerWithTimeInterval:8 repeats:YES block:^(NSTimer *timer) { puts(": ping\n"); }];
        [NSRunLoop.currentRunLoop run];
    }
    return 0;
}
