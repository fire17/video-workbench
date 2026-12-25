import java.util.*;
import javax.tools.*;
import com.sun.source.util.JavacTask;
class Parse {
    public static void main(String[] files) throws Exception {
        JavaCompiler compiler=ToolProvider.getSystemJavaCompiler();
        DiagnosticCollector<JavaFileObject> messages = new DiagnosticCollector<>();
        try (StandardJavaFileManager fm=compiler.getStandardFileManager(messages,Locale.ROOT,java.nio.charset.StandardCharsets.UTF_8)){
            JavacTask t=(JavacTask)compiler.getTask(null,fm,messages,List.of("-source","17","-Xlint:-options","-proc:none"),null,fm.getJavaFileObjects(files));
            int n=0;
            for (var unit:t.parse())n++;
            if(n!=files.length||!messages.getDiagnostics().isEmpty())throw new AssertionError(messages.getDiagnostics().toString());
            System.out.println("Parsed "+n+" Android Java files with JDK compiler syntax parser");
        }
    }
}
