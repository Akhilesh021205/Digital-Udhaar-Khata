import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Instant;

/**
 * Plain Core Java (no Spring Boot) ledger hash & audit verifier.
 * Usage: java LedgerAuditVerifier "<recordPayload>" "<expectedHashOptional>"
 */
public class LedgerAuditVerifier {
    public static String sha256(String input) throws Exception {
        MessageDigest digest = MessageDigest.getInstance("SHA-256");
        byte[] hashBytes = digest.digest(input.getBytes(StandardCharsets.UTF_8));
        StringBuilder hex = new StringBuilder();
        for (byte b : hashBytes) {
            String h = Integer.toHexString(0xff & b);
            if (h.length() == 1) hex.append('0');
            hex.append(h);
        }
        return hex.toString();
    }

    public static void main(String[] args) {
        try {
            String payload = args.length > 0 ? args[0] : "";
            String expected = args.length > 1 ? args[1] : "";
            String computed = sha256(payload);
            boolean valid = expected.isEmpty() || computed.equalsIgnoreCase(expected);

            System.out.println(
                "{\"valid\":" + valid +
                ",\"hash\":\"" + computed + "\"" +
                ",\"engine\":\"core-java\"" +
                ",\"verifiedAt\":\"" + Instant.now().toString() + "\"}"
            );
        } catch (Exception e) {
            System.err.println("{\"valid\":false,\"error\":\"" + e.getMessage() + "\"}");
            System.exit(1);
        }
    }
}
