#import <Foundation/Foundation.h>
#import <objc/message.h>

// Installs the widget Done observer (WidgetDoneHook.swift) as soon as the binary loads, in the app and in the widget
// extension: the widget's tap may run in either process before anything else of ours does. Looked up by its
// Objective-C name, so this file needs no generated Swift header in either target.
@interface ReminderWidgetDoneLoader : NSObject
@end

@implementation ReminderWidgetDoneLoader

+ (void)load {
  Class hook = NSClassFromString(@"ReminderWidgetDone");
  SEL install = NSSelectorFromString(@"install");
  if (hook != nil && [hook respondsToSelector:install]) {
    ((void (*)(id, SEL))objc_msgSend)(hook, install);
  }
}

@end
