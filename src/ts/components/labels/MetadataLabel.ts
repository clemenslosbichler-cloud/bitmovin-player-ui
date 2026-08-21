import { LabelConfig, Label } from './Label';
import { UIInstanceManager } from '../../UIManager';
import { MetadataEvent, PlayerAPI } from 'bitmovin-player';

/**
 * Enumerates the types of content that the {@link MetadataLabel} can display.
 */
export enum MetadataLabelContent {
  /**
   * Title of the data source.
   */
  Title,
  /**
   * Description of the data source.
   */
  Description,
}

/**
 * Configuration interface for {@link MetadataLabel}.
 *
 * @category Configs
 */
export interface MetadataLabelConfig extends LabelConfig {
  /**
   * The type of content that should be displayed in the label.
   */
  content: MetadataLabelContent;
  /**
   * Whether the label keeps itself up to date from in-band metadata (ID3 frames
   * on HLS, `emsg` boxes on DASH) that the stream emits during playback.
   *
   * Useful for live channels where the title and description change per item
   * without the source being reloaded.
   *
   * Default: `true`
   */
  followInbandMetadata?: boolean;
}

/**
 * A label that can be configured to display certain metadata.
 *
 * @category Labels
 */
export class MetadataLabel extends Label<MetadataLabelConfig> {
  constructor(config: MetadataLabelConfig) {
    super(config);

    this.config = this.mergeConfig(
      config,
      {
        cssClasses: ['label-metadata', 'label-metadata-' + MetadataLabelContent[config.content].toLowerCase()],
        followInbandMetadata: true,
      } as MetadataLabelConfig,
      this.config,
    );
  }

  configure(player: PlayerAPI, uimanager: UIInstanceManager): void {
    super.configure(player, uimanager);

    const config = this.getConfig();
    const uiconfig = uimanager.getConfig();

    const init = () => {
      switch (config.content) {
        case MetadataLabelContent.Title:
          this.setText(uiconfig.metadata.title);
          break;
        case MetadataLabelContent.Description:
          this.setText(uiconfig.metadata.description);
          break;
      }
    };

    const unload = () => {
      this.setText(null);
    };

    // Live channels announce the currently playing item through in-band
    // metadata instead of reloading the source, so keep the label in sync with
    // whatever the stream sends.
    const applyInbandMetadata = (event: MetadataEvent) => {
      const entry = MetadataLabel.readMetadataEntry(event, config.content);

      if (entry != null) {
        this.setText(entry);
      }
    };

    // Init label
    init();
    // Clear labels when source is unloaded
    player.on(player.exports.PlayerEvent.SourceUnloaded, unload);

    if (config.followInbandMetadata) {
      player.on(player.exports.PlayerEvent.Metadata, applyInbandMetadata);
    }

    uimanager.getConfig().events.onUpdated.subscribe(init);
  }

  /**
   * Extracts the value for the configured {@link MetadataLabelContent} from an
   * in-band metadata event, or `null` when the event carries nothing for it.
   */
  private static readMetadataEntry(event: MetadataEvent, content: MetadataLabelContent): string | null {
    const frames = (event.metadata as any)?.frames;

    if (!Array.isArray(frames)) {
      return null;
    }

    // TIT2 is the ID3 title frame, TIT3 the subtitle/description refinement.
    const key = content === MetadataLabelContent.Title ? 'TIT2' : 'TIT3';
    const frame = frames.find(candidate => candidate?.key === key);

    return typeof frame?.value === 'string' ? frame.value : null;
  }
}
