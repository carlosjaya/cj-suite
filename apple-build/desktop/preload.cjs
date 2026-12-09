const {contextBridge}=require('electron');contextBridge.exposeInMainWorld('XtreamDesktop',{proxy:true});
