package com.kotobloom.app;

import android.content.res.AssetManager;
import java.io.IOException;
import java.io.InputStream;
import org.tukaani.xz.XZInputStream;

final class PackedDictionaries {
    private PackedDictionaries(){}

    static InputStream open(AssetManager assets,String name) throws IOException{
        InputStream file=assets.open(name,AssetManager.ACCESS_STREAMING);
        try{return new XZInputStream(file,8192);}
        catch(IOException failure){file.close();throw failure;}
    }
}
