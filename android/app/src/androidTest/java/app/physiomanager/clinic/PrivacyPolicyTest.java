package app.physiomanager.clinic;

import android.content.Context;
import android.content.pm.ApplicationInfo;
import android.content.pm.ProviderInfo;
import android.security.NetworkSecurityPolicy;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;
import static org.junit.Assert.*;
import org.junit.Test;
import org.junit.runner.RunWith;

@RunWith(AndroidJUnit4.class)
public class PrivacyPolicyTest {
    @Test public void appHasNoBackupsOrPublicFileProvider() {
        Context app = InstrumentationRegistry.getInstrumentation().getTargetContext();
        String id = app.getPackageName();
        assertTrue(id.equals("app.physiomanager.clinic") || id.equals("app.physiomanager.clinic.qa"));
        assertEquals(0, app.getApplicationInfo().flags & ApplicationInfo.FLAG_ALLOW_BACKUP);
        ProviderInfo files = app.getPackageManager().resolveContentProvider(id + ".fileprovider", 0);
        assertNotNull(files);
        assertFalse(files.exported);
        assertTrue(files.grantUriPermissions);
        NetworkSecurityPolicy policy = NetworkSecurityPolicy.getInstance();
        assertFalse(policy.isCleartextTrafficPermitted("example.com"));
        assertEquals(id.endsWith(".qa"), policy.isCleartextTrafficPermitted("127.0.0.1"));
    }
}