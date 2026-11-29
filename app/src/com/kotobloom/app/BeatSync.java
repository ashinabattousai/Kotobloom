package com.kotobloom.app;

import java.util.ArrayDeque;

final class BeatSync {
    private static final long SAMPLE_AGE=30000;
    private final ArrayDeque<Sample> samples=new ArrayDeque<>();

    private static final class Sample {
        final long received,rtt,offset;
        Sample(long sent,long received,long host){
            this.received=received;
            rtt=received-sent;
            offset=host-(sent+rtt/2);
        }
    }

    void sample(long sent,long received,long host){
        if(received<sent||received-sent>5000)return;
        while(!samples.isEmpty()&&received-samples.peekFirst().received>SAMPLE_AGE)samples.removeFirst();
        samples.addLast(new Sample(sent,received,host));
        if(samples.size()>40)samples.removeFirst();
    }

    private Sample best(){
        Sample best=null;
        for(Sample sample:samples)if(best==null||sample.rtt<=best.rtt)best=sample;
        return best;
    }

    long offset(){Sample best=best();return best==null?0:best.offset;}
    long roundTrip(){Sample best=best();return best==null?-1:best.rtt;}

    static int position(int at,int duration,boolean playing,float rate,long frameTime,long hostNow){
        double delta=playing?Math.max(0,Math.min(15000,hostNow-frameTime))*rate:0;
        return (int)Math.min(Math.max(0,duration),Math.max(0,Math.round(at+delta)));
    }
}
