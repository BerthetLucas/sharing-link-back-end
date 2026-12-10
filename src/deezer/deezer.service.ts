import { HttpService } from '@nestjs/axios';
import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { lastValueFrom } from 'rxjs';
import type { DeezerApiSearchResponse, DeezerApiTrackResponse } from './types';

@Injectable()
export class DeezerService {
  private readonly logger = new Logger(DeezerService.name);

  constructor(private readonly httpService: HttpService) {}

  async searchDeezerSongByMetaData(
    artist: string,
    album: string,
    track: string,
  ): Promise<{ link: string; cover: string }> {
    // Deezer returns no result when `album:` is combined with other filters, so search
    // by artist + track and use the album only to pick the best match.
    const query = `artist:"${artist}" track:"${track}"`;

    try {
      const response = await lastValueFrom(
        this.httpService.get<DeezerApiSearchResponse>('https://api.deezer.com/search', {
          params: { q: query },
        }),
      );

      const results = response.data.data;
      if (!results.length) {
        throw new BadRequestException('Song not found');
      }

      const match =
        results.find((result) => result.album.title.toLowerCase() === album.toLowerCase()) ??
        results[0];

      return { link: match.link, cover: match.album.cover_big };
    } catch (error) {
      if (error instanceof BadRequestException) throw error;
      this.logger.error('Deezer search API error', error);
      throw new BadRequestException('Deezer API error');
    }
  }

  async getDeezerSongId(url: string): Promise<string> {
    try {
      const response = await lastValueFrom(this.httpService.get<string>(url));
      const html = response.data;

      const match = /https:\/\/www\.deezer\.com\/[a-z]{2}\/track\/(\d+)/i.exec(html);
      if (!match) {
        throw new BadRequestException('Could not extract Deezer ID from URL');
      }

      return match[1];
    } catch (error) {
      if (error instanceof BadRequestException) throw error;
      this.logger.error('Deezer URL fetch error', error);
      throw new BadRequestException('Failed to fetch URL');
    }
  }

  async getDeezerSongById(id: string): Promise<{ album: string; artist: string; track: string }> {
    try {
      const response = await lastValueFrom(
        this.httpService.get<DeezerApiTrackResponse>(`https://api.deezer.com/track/${id}`),
      );

      if (!response.data.title) {
        throw new BadRequestException('Track not found');
      }

      const track = response.data.title;
      const album = response.data.album.title;
      const artist = response.data.artist.name;

      return { album, artist, track };
    } catch (error) {
      if (error instanceof BadRequestException) throw error;
      this.logger.error('Deezer track API error', error);
      throw new BadRequestException('Deezer API error');
    }
  }
}
