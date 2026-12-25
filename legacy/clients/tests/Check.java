package live.genie.studio;
public class Check {
    public static void main(String[] args){
        for(int x=0;x<=100;x++){
            int k=Math.abs(6-x)<Math.abs(50-x)?0:Math.abs(50-x)<Math.abs(97-x)?1:2;
            if(k!=Delivery.band(x)||Delivery.pitch(x)<.94||Delivery.rate(x)>1.11)throw new AssertionError(x);
        }
        if(!Delivery.combine(" שלום "," כאן ").equals("שלום\nכאן"))throw new AssertionError();
        if(!Delivery.combine("","כאן").equals("כאן"))throw new AssertionError();
        System.out.println("101 delivery bands and 2 Hebrew transcript joins passed");
    }
}
