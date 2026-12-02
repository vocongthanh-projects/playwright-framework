package vn.ots.qc.web.page;

import com.microsoft.playwright.Page;
import java.util.Objects;
import java.util.function.Supplier;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import vn.ots.qc.web.config.FrameworkConfig;
import vn.ots.qc.web.interaction.ElementActions;
import vn.ots.qc.web.locator.LocatorDefinition;

/** Base for components whose child locators must stay inside a resolved root. */
public abstract class BaseComponent {
    private final Logger logger = LoggerFactory.getLogger(getClass());
    protected final ElementActions actions;

    protected BaseComponent(Page page, FrameworkConfig config, LocatorDefinition root) {
        actions = new ElementActions(page, config).within(root);
    }

    protected void step(String description, Runnable body) {
        Objects.requireNonNull(description, "description must not be null");
        Objects.requireNonNull(body, "body must not be null");
        logger.info("{}: {}", getClass().getSimpleName(), description);
        body.run();
    }

    protected <T> T step(String description, Supplier<T> body) {
        Objects.requireNonNull(description, "description must not be null");
        Objects.requireNonNull(body, "body must not be null");
        logger.info("{}: {}", getClass().getSimpleName(), description);
        return body.get();
    }
}
