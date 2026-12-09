import { Capacitor, CapacitorHttp } from '@capacitor/core';
if (Capacitor.isNativePlatform()) window.XtreamNative = {get: (url) => CapacitorHttp.get({url,connectTimeout:12000,readTimeout:20000,responseType:'text'})};
