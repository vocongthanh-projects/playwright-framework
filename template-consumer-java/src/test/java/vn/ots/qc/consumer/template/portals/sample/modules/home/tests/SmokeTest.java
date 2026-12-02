package vn.ots.qc.consumer.template.portals.sample.modules.home.tests;

import org.testng.Assert;
import org.testng.annotations.Test;
import vn.ots.qc.consumer.template.portals.sample.modules.home.pages.SamplePage;
import vn.ots.qc.web.testng.BaseWebTest;

import java.nio.charset.StandardCharsets;
import java.util.Base64;

/**
 * Kiểm thử khói (Smoke Test) offline cho dự án consumer Java Web theo chuẩn FLI.
 *
 * <p>DỮ LIỆU — Nạp tài liệu HTML nội tuyến dạng Base64 để kiểm chứng runner, {@code BasePage.step(...)}
 * và bộ định vị {@code WebLocators} mà không phụ thuộc môi trường thật.
 */
public final class SmokeTest extends BaseWebTest {
    @Test(description = "SMK0.1 Khởi tạo trình duyệt, nạp tài liệu mẫu và thực thi luồng Page Object")
    public void startsBrowserAndUsesConsumerPageObject() {
        String html = "<main><h1>Consumer template ready</h1>"
                + "<button onclick=\"document.querySelector('[data-testid=sample-status]').textContent='continued'\">"
                + "Continue</button><p data-testid='sample-status'></p></main>";
        String document = "data:text/html;base64," + Base64.getEncoder()
                .encodeToString(html.getBytes(StandardCharsets.UTF_8));

        // step 1 — "Nạp tài liệu HTML mẫu và kiểm tra tiêu đề sẵn sàng."
        page().navigate(document);
        SamplePage samplePage = new SamplePage(page(), config());
        Assert.assertTrue(samplePage.isReady());

        // step 2 — "Bấm nút Continue và xác nhận trạng thái cập nhật thành 'continued'."
        samplePage.continueFlow();
        samplePage.shouldShowContinuedStatus();
    }
}
